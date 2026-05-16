import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import OpenAI from "openai";

const app = Fastify({ logger: true });
const prisma = new PrismaClient();

// Groq client (OpenAI-compatible)
const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1"
});

await app.register(cors, {
  origin: true,
  credentials: true
});

await app.register(cookie, {
  secret: "pixelin-dev-secret-change-me"
});

const SESSION_COOKIE = "pixelin_session";

// ---------- helpers ----------
function normalizeEmail(email) {
  return (email || "").trim().toLowerCase();
}

function toUtcDateOnly(yyyyMmDd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) throw new Error("date must be YYYY-MM-DD");
  return new Date(`${yyyyMmDd}T00:00:00.000Z`);
}

async function getCurrentUser(req) {
  const sid = req.cookies?.[SESSION_COOKIE];
  if (!sid) return null;

  const session = await prisma.session.findUnique({
    where: { id: sid },
    include: { user: true }
  });

  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) return null;

  return session.user;
}

function requireRole(user, roles) {
  if (!user) {
    const err = new Error("Unauthorized");
    err.statusCode = 401;
    throw err;
  }
  if (!roles.includes(user.role)) {
    const err = new Error("Forbidden");
    err.statusCode = 403;
    throw err;
  }
}

function safeTrim(s) {
  const t = (s || "").toString().trim();
  return t.length ? t : null;
}

// nice JSON errors
app.setErrorHandler((err, req, reply) => {
  const code = err.statusCode || 500;
  reply.code(code).send({ error: err.message || "Server error" });
});

// ---------- health ----------
app.get("/health", async () => ({ ok: true }));

// ---------- AI Assistant (Groq + tool calling) ----------
const LLM_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

function isAdmin(user) {
  return user?.role === "ADMIN";
}

async function findDepartmentByNameInsensitive(name) {
  const n = (name || "").trim();
  if (!n) return null;

  const all = await prisma.department.findMany({
    select: { id: true, name: true, building: { select: { id: true, name: true } } }
  });

  return all.find((d) => d.name.toLowerCase() === n.toLowerCase()) || null;
}

async function findBuildingByNameInsensitive(name) {
  const n = (name || "").trim();
  if (!n) return null;

  const all = await prisma.building.findMany({ select: { id: true, name: true } });
  return all.find((b) => b.name.toLowerCase() === n.toLowerCase()) || null;
}

async function getOrCreateBuildingByName(buildingName) {
  const n = safeTrim(buildingName);
  if (!n) return null;

  const found = await findBuildingByNameInsensitive(n);
  if (found) return found;

  const created = await prisma.building.create({
    data: { name: n }
  });

  return { id: created.id, name: created.name };
}

async function runTool({ name, args, user }) {
  // Admin-only mutating tools:
  if (["createDepartment", "createSection", "createSubject", "createRoom", "createBuilding"].includes(name)) {
    if (!isAdmin(user)) {
      const err = new Error("Only admin can create data.");
      err.statusCode = 403;
      throw err;
    }
  }

  switch (name) {
    // ---------- CREATE ----------
    case "createBuilding": {
      const { buildingName, headName } = args || {};
      if (!buildingName) throw Object.assign(new Error("buildingName required"), { statusCode: 400 });

      const data = await prisma.building.create({
        data: { name: buildingName.trim(), headName: safeTrim(headName) }
      });

      return { ok: true, data };
    }

    case "createDepartment": {
      const { buildingName, deptName, hodName } = args || {};
      if (!deptName) throw Object.assign(new Error("deptName required"), { statusCode: 400 });

      const b = await getOrCreateBuildingByName(buildingName || "Main Building");
      const data = await prisma.department.create({
        data: {
          buildingId: b.id,
          name: deptName.trim(),
          hodName: safeTrim(hodName)
        }
      });

      return { ok: true, data };
    }

    case "createSection": {
      const { departmentName, sectionName } = args || {};
      if (!departmentName || !sectionName) {
        throw Object.assign(new Error("departmentName and sectionName required"), { statusCode: 400 });
      }

      const dept = await findDepartmentByNameInsensitive(departmentName);
      if (!dept) return { ok: false, error: `Department '${departmentName}' not found.` };

      const data = await prisma.section.create({
        data: { departmentId: dept.id, name: sectionName.trim() }
      });
      return { ok: true, data };
    }

    case "createSubject": {
      const { departmentName, subjectCode, subjectName } = args || {};
      if (!departmentName || !subjectCode || !subjectName) {
        throw Object.assign(new Error("departmentName, subjectCode, subjectName required"), { statusCode: 400 });
      }

      const dept = await findDepartmentByNameInsensitive(departmentName);
      if (!dept) return { ok: false, error: `Department '${departmentName}' not found.` };

      const data = await prisma.subject.create({
        data: {
          departmentId: dept.id,
          code: subjectCode.trim().toUpperCase(),
          name: subjectName.trim()
        }
      });

      return { ok: true, data };
    }

    case "createRoom": {
      const { buildingName, roomName, label, departmentName } = args || {};
      if (!roomName) throw Object.assign(new Error("roomName required"), { statusCode: 400 });

      const b = await getOrCreateBuildingByName(buildingName || "Main Building");

      let departmentId = null;
      if (departmentName) {
        const dept = await findDepartmentByNameInsensitive(departmentName);
        if (dept) departmentId = dept.id;
      }

      const data = await prisma.room.create({
        data: {
          buildingId: b.id,
          name: roomName.trim(),
          label: safeTrim(label),
          departmentId
        }
      });

      return { ok: true, data };
    }

    // ---------- LIST ----------
    case "listBuildings": {
      const data = await prisma.building.findMany({
        orderBy: { name: "asc" },
        include: { departments: true, rooms: true }
      });
      return { ok: true, data };
    }

    case "listDepartments": {
      const data = await prisma.department.findMany({
        include: { building: true },
        orderBy: [{ building: { name: "asc" } }, { name: "asc" }]
      });
      return { ok: true, data };
    }

    case "listSections": {
      const data = await prisma.section.findMany({
        include: { department: true },
        orderBy: [{ department: { name: "asc" } }, { name: "asc" }]
      });
      return { ok: true, data };
    }

    case "listSubjects": {
      const data = await prisma.subject.findMany({
        include: { department: true },
        orderBy: [{ department: { name: "asc" } }, { code: "asc" }]
      });
      return { ok: true, data };
    }

    // ---------- READ/QUERY ----------
    case "myTimetableTomorrow": {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const day = tomorrow.getDay();

      if (user.role === "FACULTY") {
        const data = await prisma.timetableEntry.findMany({
          where: { facultyId: user.id, dayOfWeek: day },
          include: { subject: true, room: { include: { building: true } }, section: true },
          orderBy: [{ startTime: "asc" }]
        });
        return { ok: true, data, meta: { dayOfWeek: day } };
      }

      if (user.role === "STUDENT") {
        const enrollment = await prisma.enrollment.findFirst({ where: { studentId: user.id } });
        if (!enrollment) return { ok: true, data: [], note: "Not enrolled in any section." };

        const data = await prisma.timetableEntry.findMany({
          where: { sectionId: enrollment.sectionId, dayOfWeek: day },
          include: { subject: true, room: { include: { building: true } }, faculty: true, section: true },
          orderBy: [{ startTime: "asc" }]
        });
        return { ok: true, data, meta: { dayOfWeek: day } };
      }

      const data = await prisma.timetableEntry.findMany({
        where: { dayOfWeek: day },
        include: { subject: true, room: { include: { building: true } }, faculty: true, section: true },
        orderBy: [{ startTime: "asc" }]
      });
      return { ok: true, data, meta: { dayOfWeek: day } };
    }

    case "search": {
      const { q } = args || {};
      if (!q) return { ok: true, data: [] };

      const kw = q.trim();

      const [buildings, departments, sections, subjects] = await Promise.all([
        prisma.building.findMany({ where: { name: { contains: kw } } }),
        prisma.department.findMany({ where: { name: { contains: kw } }, include: { building: true } }),
        prisma.section.findMany({ where: { name: { contains: kw } }, include: { department: true } }),
        prisma.subject.findMany({
          where: { OR: [{ code: { contains: kw } }, { name: { contains: kw } }] },
          include: { department: true }
        })
      ]);

      return { ok: true, data: { buildings, departments, sections, subjects } };
    }

    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}

const toolSpecs = [
  {
    type: "function",
    function: {
      name: "createBuilding",
      description: "Create a new building (ADMIN only).",
      parameters: {
        type: "object",
        properties: {
          buildingName: { type: "string" },
          headName: { type: "string" }
        },
        required: ["buildingName"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "createDepartment",
      description: "Create a new department under a building (ADMIN only).",
      parameters: {
        type: "object",
        properties: {
          buildingName: { type: "string" },
          deptName: { type: "string" },
          hodName: { type: "string" }
        },
        required: ["deptName"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "createSection",
      description: "Create a section under a department by department name (ADMIN only).",
      parameters: {
        type: "object",
        properties: {
          departmentName: { type: "string" },
          sectionName: { type: "string" }
        },
        required: ["departmentName", "sectionName"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "createSubject",
      description: "Create a subject under a department by department name (ADMIN only).",
      parameters: {
        type: "object",
        properties: {
          departmentName: { type: "string" },
          subjectCode: { type: "string" },
          subjectName: { type: "string" }
        },
        required: ["departmentName", "subjectCode", "subjectName"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "createRoom",
      description:
        "Create a room inside a building; optionally assign it to a department (ADMIN only).",
      parameters: {
        type: "object",
        properties: {
          buildingName: { type: "string" },
          roomName: { type: "string" },
          label: { type: "string" },
          departmentName: { type: "string" }
        },
        required: ["roomName"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "listBuildings",
      description: "List buildings with departments and rooms.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "listDepartments",
      description: "List all departments.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "listSections",
      description: "List all sections with their departments.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "listSubjects",
      description: "List all subjects with their departments.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "myTimetableTomorrow",
      description: "Get tomorrow timetable for the current user.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "search",
      description: "Search buildings/departments/sections/subjects by keyword.",
      parameters: {
        type: "object",
        properties: { q: { type: "string" } },
        required: ["q"]
      }
    }
  }
];

function safeJsonParse(s) {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
}

app.post("/ai/chat", async (req, reply) => {
  const user = await getCurrentUser(req);
  if (!user) return reply.code(401).send({ error: "Unauthorized" });

  if (!process.env.GROQ_API_KEY) {
    return reply.code(500).send({ error: "GROQ_API_KEY not configured on server" });
  }

  const { message, pendingAction } = req.body || {};

  // Confirm -> execute tool
  if (pendingAction?.confirm === true) {
    const result = await runTool({ name: pendingAction.name, args: pendingAction.args, user });
    return { data: { mode: "executed", result, text: "Done." } };
  }

  if (!message) return reply.code(400).send({ error: "message required" });

  const system = `
You are Pixelin Assistant.

Rules:
- Current user role: ${user.role}
- If user is not ADMIN: never call mutating tools.
- For ADMIN: you MAY propose create tools, but the server will require confirmation before execution.
- If user asks for counts/lists, use list tools.
- Keep responses concise.
When you call a tool, do NOT repeat the tool call again after receiving tool results. Provide the final answer.
`;

  const messages = [
    { role: "system", content: system },
    { role: "user", content: message }
  ];

  for (let step = 0; step < 3; step++) {
    const completion = await groq.chat.completions.create({
      model: LLM_MODEL,
      messages,
      tools: toolSpecs,
      tool_choice: "auto",
      temperature: 0.2
    });

    const assistantMsg = completion.choices?.[0]?.message;

    const toolCalls = assistantMsg?.tool_calls || [];
    if (toolCalls.length > 0) {
      const first = toolCalls[0];
      const name = first.function?.name;
      const args = safeJsonParse(first.function?.arguments || "{}");

      const mutating = ["createBuilding", "createDepartment", "createSection", "createSubject", "createRoom"].includes(
        name
      );

      if (mutating && user.role !== "ADMIN") {
        return { data: { mode: "answered", text: "Only ADMIN can create or edit data." } };
      }

      if (mutating) {
        return {
          data: {
            mode: "pending",
            text: `I will run: ${name} with ${JSON.stringify(args)}. Confirm?`,
            pendingAction: { name, args }
          }
        };
      }

      const toolResult = await runTool({ name, args, user });

      messages.push({
        role: "assistant",
        content: "",
        tool_calls: toolCalls
      });

      messages.push({
        role: "tool",
        tool_call_id: first.id,
        name,
        content: JSON.stringify(toolResult)
      });

      continue;
    }

    const text = assistantMsg?.content?.trim();
    return { data: { mode: "answered", text: text || "OK" } };
  }

  return {
    data: {
      mode: "answered",
      text: "I tried to fetch that, but the assistant got stuck. Please try again or rephrase."
    }
  };
});

// ---------- DEV seed: first admin (optional) ----------
app.post("/seed/admin", async (req, reply) => {
  const { email, password, name } = req.body || {};
  if (!email || !password || !name) {
    return reply.code(400).send({ error: "email, password, name required" });
  }

  const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
  if (adminCount > 0) {
    return reply.code(400).send({ error: "Admin already exists." });
  }

  const user = await prisma.user.create({
    data: {
      email: normalizeEmail(email),
      name: name.trim(),
      role: "ADMIN",
      passwordHash: await bcrypt.hash(password, 10)
    },
    select: { id: true, email: true, name: true, role: true }
  });

  return { data: user };
});

// ---------- AUTH ----------
app.post("/auth/register", async (req, reply) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !password || !role) {
    return reply.code(400).send({ error: "name, email, password, role required" });
  }

  const allowed = ["ADMIN", "FACULTY", "STUDENT"];
  if (!allowed.includes(role)) {
    return reply.code(400).send({ error: "role must be ADMIN, FACULTY, or STUDENT" });
  }

  const normalizedEmail = normalizeEmail(email);
  const exists = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (exists) return reply.code(400).send({ error: "Email already registered" });

  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      role,
      passwordHash: await bcrypt.hash(password, 10)
    },
    select: { id: true, name: true, email: true, role: true }
  });

  return { data: user };
});

app.post("/auth/login", async (req, reply) => {
  const { email, password } = req.body || {};
  if (!email || !password) return reply.code(400).send({ error: "email and password required" });

  const user = await prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
  if (!user) return reply.code(401).send({ error: "Invalid credentials" });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return reply.code(401).send({ error: "Invalid credentials" });

  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);
  const session = await prisma.session.create({ data: { userId: user.id, expiresAt } });

  reply.setCookie(SESSION_COOKIE, session.id, {
    path: "/",
    httpOnly: true,
    sameSite: "lax"
  });

  return { data: { id: user.id, name: user.name, role: user.role, email: user.email } };
});

app.get("/auth/me", async (req) => {
  const user = await getCurrentUser(req);
  if (!user) return { data: null };
  return { data: { id: user.id, name: user.name, role: user.role, email: user.email } };
});

app.post("/auth/logout", async (req, reply) => {
  const sid = req.cookies?.[SESSION_COOKIE];
  if (sid) await prisma.session.delete({ where: { id: sid } }).catch(() => {});
  reply.clearCookie(SESSION_COOKIE, { path: "/" });
  return { ok: true };
});

// ---------- Admin CRUD (Infrastructure) ----------
app.get("/admin/buildings", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);

  const data = await prisma.building.findMany({
    orderBy: { name: "asc" },
    include: {
      departments: { orderBy: { name: "asc" } },
      rooms: { orderBy: { name: "asc" } }
    }
  });

  return { data };
});

app.post("/admin/buildings", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);

  const { name, headName } = req.body || {};
  if (!name) throw Object.assign(new Error("name required"), { statusCode: 400 });

  const data = await prisma.building.create({
    data: { name: name.trim(), headName: safeTrim(headName) }
  });

  return { data };
});

app.get("/admin/departments", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);

  const buildingId = req.query?.buildingId?.toString();

  const data = await prisma.department.findMany({
    where: buildingId ? { buildingId } : undefined,
    include: { building: true },
    orderBy: [{ building: { name: "asc" } }, { name: "asc" }]
  });

  return { data };
});

app.post("/admin/departments", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);

  const { buildingId, name, hodName } = req.body || {};
  if (!buildingId || !name) {
    throw Object.assign(new Error("buildingId and name required"), { statusCode: 400 });
  }

  const data = await prisma.department.create({
    data: { buildingId, name: name.trim(), hodName: safeTrim(hodName) }
  });

  return { data };
});

app.get("/admin/rooms", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);

  const buildingId = req.query?.buildingId?.toString();

  const data = await prisma.room.findMany({
    where: buildingId ? { buildingId } : undefined,
    include: { building: true, department: true },
    orderBy: [{ building: { name: "asc" } }, { name: "asc" }]
  });

  return { data };
});

app.post("/admin/rooms", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);

  const { buildingId, name, label, departmentId } = req.body || {};
  if (!buildingId || !name) {
    throw Object.assign(new Error("buildingId and name required"), { statusCode: 400 });
  }

  const data = await prisma.room.create({
    data: {
      buildingId,
      name: name.trim(),
      label: safeTrim(label),
      departmentId: departmentId ? departmentId.toString() : null
    }
  });

  return { data };
});

// ---------- Admin CRUD (existing: sections/subjects/users/enrollments/assignments/timetable) ----------
app.get("/admin/sections", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const data = await prisma.section.findMany({
    include: { department: { include: { building: true } } },
    orderBy: [{ department: { name: "asc" } }, { name: "asc" }]
  });
  return { data };
});

app.post("/admin/sections", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const { departmentId, name } = req.body || {};
  if (!departmentId || !name) {
    throw Object.assign(new Error("departmentId and name required"), { statusCode: 400 });
  }
  const data = await prisma.section.create({ data: { departmentId, name: name.trim() } });
  return { data };
});

app.get("/admin/subjects", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const data = await prisma.subject.findMany({
    include: { department: { include: { building: true } } },
    orderBy: [{ department: { name: "asc" } }, { code: "asc" }]
  });
  return { data };
});

app.post("/admin/subjects", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const { departmentId, code, name } = req.body || {};
  if (!departmentId || !code || !name) {
    throw Object.assign(new Error("departmentId, code, name required"), { statusCode: 400 });
  }
  const data = await prisma.subject.create({
    data: { departmentId, code: code.trim().toUpperCase(), name: name.trim() }
  });
  return { data };
});

app.get("/admin/users", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const data = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, createdAt: true }
  });
  return { data };
});

app.post("/admin/users", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const { name, email, role, password } = req.body || {};
  if (!name || !email || !role || !password) {
    throw Object.assign(new Error("name, email, role, password required"), { statusCode: 400 });
  }

  const allowed = ["ADMIN", "FACULTY", "STUDENT"];
  if (!allowed.includes(role)) {
    throw Object.assign(new Error("role must be ADMIN, FACULTY, or STUDENT"), { statusCode: 400 });
  }

  const data = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizeEmail(email),
      role,
      passwordHash: await bcrypt.hash(password, 10)
    },
    select: { id: true, name: true, email: true, role: true, createdAt: true }
  });

  return { data };
});

app.get("/admin/enrollments", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const data = await prisma.enrollment.findMany({
    include: { section: { include: { department: { include: { building: true } } } }, student: true }
  });
  return { data };
});

app.post("/admin/enrollments", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const { sectionId, studentId } = req.body || {};
  if (!sectionId || !studentId) {
    throw Object.assign(new Error("sectionId, studentId required"), { statusCode: 400 });
  }

  const stu = await prisma.user.findUnique({ where: { id: studentId } });
  if (!stu || stu.role !== "STUDENT") {
    throw Object.assign(new Error("studentId must be a STUDENT user"), { statusCode: 400 });
  }

  const data = await prisma.enrollment.create({ data: { sectionId, studentId } });
  return { data };
});

app.get("/admin/assignments", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const data = await prisma.facultyAssignment.findMany({
    include: {
      section: { include: { department: { include: { building: true } } } },
      subject: true,
      faculty: true
    }
  });
  return { data };
});
// ---------- Infrastructure (read-only for any logged-in user) ----------
app.get("/infra/buildings", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN", "FACULTY", "STUDENT"]);

  const data = await prisma.building.findMany({
    orderBy: { name: "asc" },
    include: {
      departments: { orderBy: { name: "asc" } },
      rooms: { orderBy: { name: "asc" }, include: { department: true } }
    }
  });

  return { data };
});

app.post("/admin/assignments", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const { sectionId, subjectId, facultyId } = req.body || {};
  if (!sectionId || !subjectId || !facultyId) {
    throw Object.assign(new Error("sectionId, subjectId, facultyId required"), { statusCode: 400 });
  }

  const fac = await prisma.user.findUnique({ where: { id: facultyId } });
  if (!fac || fac.role !== "FACULTY") {
    throw Object.assign(new Error("facultyId must be a FACULTY user"), { statusCode: 400 });
  }

  const data = await prisma.facultyAssignment.create({ data: { sectionId, subjectId, facultyId } });
  return { data };
});

// ---------- Timetable ----------
app.get("/admin/timetable", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const data = await prisma.timetableEntry.findMany({
    include: { section: true, subject: true, room: { include: { building: true } }, faculty: true },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }]
  });
  return { data };
});

app.post("/admin/timetable", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN"]);
  const { sectionId, subjectId, facultyId, roomId, dayOfWeek, startTime, endTime } = req.body || {};
  if (!sectionId || !subjectId || !facultyId || !roomId || dayOfWeek === undefined || !startTime || !endTime) {
    throw Object.assign(
      new Error("sectionId, subjectId, facultyId, roomId, dayOfWeek, startTime, endTime required"),
      { statusCode: 400 }
    );
  }

  const data = await prisma.timetableEntry.create({
    data: {
      sectionId,
      subjectId,
      facultyId,
      roomId,
      dayOfWeek: Number(dayOfWeek),
      startTime,
      endTime
    }
  });

  return { data };
});

// Student timetable (based on enrollment)
app.get("/student/timetable", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["STUDENT"]);

  const enrollment = await prisma.enrollment.findFirst({ where: { studentId: user.id } });
  if (!enrollment) return { data: [] };

  const data = await prisma.timetableEntry.findMany({
    where: { sectionId: enrollment.sectionId },
    include: { subject: true, room: { include: { building: true } }, faculty: true, section: true },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }]
  });

  return { data };
});

// Faculty timetable
app.get("/faculty/timetable", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["FACULTY"]);

  const data = await prisma.timetableEntry.findMany({
    where: { facultyId: user.id },
    include: { subject: true, room: { include: { building: true } }, section: true },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }]
  });

  return { data };
});

// ---------- Attendance ----------
app.post("/attendance/session", async (req, reply) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["FACULTY"]);

  const { sectionId, subjectId, date } = req.body || {};
  if (!sectionId || !subjectId || !date) {
    return reply.code(400).send({ error: "sectionId, subjectId, date required" });
  }

  const assignment = await prisma.facultyAssignment.findFirst({
    where: { sectionId, subjectId, facultyId: user.id }
  });
  if (!assignment) return reply.code(403).send({ error: "Not assigned to this class" });

  const day = toUtcDateOnly(date);

  const session = await prisma.attendanceSession.upsert({
    where: { sectionId_subjectId_date: { sectionId, subjectId, date: day } },
    update: {},
    create: { sectionId, subjectId, facultyId: user.id, date: day }
  });

  return { data: session };
});

app.get("/sections/roster", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["ADMIN", "FACULTY"]);

  const sectionId = req.query?.sectionId?.toString();
  if (!sectionId) throw Object.assign(new Error("sectionId required"), { statusCode: 400 });

  const enrollments = await prisma.enrollment.findMany({
    where: { sectionId },
    include: { student: true }
  });

  const students = enrollments
    .map((e) => e.student)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => ({ id: s.id, name: s.name, email: s.email }));

  return { data: students };
});

app.post("/attendance/mark", async (req, reply) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["FACULTY"]);

  const { sessionId, records } = req.body || {};
  if (!sessionId || !Array.isArray(records)) {
    return reply.code(400).send({ error: "sessionId and records[] required" });
  }

  const session = await prisma.attendanceSession.findUnique({ where: { id: sessionId } });
  if (!session || session.facultyId !== user.id) return reply.code(403).send({ error: "Forbidden" });

  await prisma.$transaction(
    records.map((r) => {
      if (!r.studentId || !r.status) throw new Error("record needs studentId, status");
      return prisma.attendanceRecord.upsert({
        where: { sessionId_studentId: { sessionId, studentId: r.studentId } },
        update: { status: r.status },
        create: { sessionId, studentId: r.studentId, status: r.status }
      });
    })
  );

  return { ok: true };
});

app.get("/student/attendance/summary", async (req) => {
  const user = await getCurrentUser(req);
  requireRole(user, ["STUDENT"]);

  const enrollment = await prisma.enrollment.findFirst({ where: { studentId: user.id } });
  if (!enrollment) return { data: [] };

  const sectionId = enrollment.sectionId;

  const sessions = await prisma.attendanceSession.findMany({
    where: { sectionId },
    include: { subject: true }
  });

  const records = await prisma.attendanceRecord.findMany({
    where: { studentId: user.id, session: { sectionId } },
    include: { session: { include: { subject: true } } }
  });

  const bySubject = new Map();

  for (const s of sessions) {
    const key = s.subjectId;
    if (!bySubject.has(key)) bySubject.set(key, { subject: s.subject, total: 0, present: 0 });
    bySubject.get(key).total += 1;
  }

  for (const r of records) {
    const key = r.session.subjectId;
    if (!bySubject.has(key)) continue;
    if (r.status === "PRESENT") bySubject.get(key).present += 1;
  }

  const out = Array.from(bySubject.values()).map((x) => ({
    subjectCode: x.subject.code,
    subjectName: x.subject.name,
    total: x.total,
    present: x.present,
    percentage: x.total === 0 ? 0 : Math.round((x.present / x.total) * 100)
  }));

  return { data: out };
});

// ---------- start ----------
app.listen({ port: 4000, host: "0.0.0.0" });