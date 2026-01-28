import "dotenv/config";
import express from "express";
import cors from "cors";
import prisma from "./prisma";
import { Prisma } from "@prisma/client";
import jwt, { JwtPayload } from "jsonwebtoken";
import bcrypt from "bcryptjs";

// Utilidades básicas de validación
const isNonEmptyString = (value: any) => typeof value === "string" && value.trim().length > 0;
const isPositiveInt = (value: any) => Number.isInteger(value) && value > 0;
const isNonNegativeNumber = (value: any) => typeof value === "number" && Number.isFinite(value) && value >= 0;

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const JWT_EXPIRES_IN = "2h";

type AuthPayload = { sub: number; username: string; rol: string };

function createToken(payload: AuthPayload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function authMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.toLowerCase().startsWith("bearer ")) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload | string;
    if (!decoded || typeof decoded === "string") {
      return res.status(401).json({ error: "invalid token" });
    }
    const userPayload: AuthPayload = {
      sub: Number(decoded.sub),
      username: String((decoded as any).username),
      rol: String((decoded as any).rol),
    };
    (req as any).user = userPayload;
    return next();
  } catch (error) {
    return res.status(401).json({ error: "invalid token" });
  }
}

function requireRole(roles: string[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const user = (req as any).user as AuthPayload | undefined;
    if (!user) return res.status(401).json({ error: "unauthorized" });
    if (!roles.includes(user.rol)) return res.status(403).json({ error: "forbidden" });
    return next();
  };
}

async function generateUniqueCode() {
  for (let i = 0; i < 10; i++) {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const exists = await prisma.pieza.findFirst({ where: { codigo_referencia: code } });
    if (!exists) return code;
  }
  throw new Error("unable to generate unique code");
}

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Auth
app.post("/auth/login", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "username and password are required" });
  }

  const user = await prisma.usuario.findUnique({ where: { username } });
  if (!user) return res.status(401).json({ error: "invalid credentials" });

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return res.status(401).json({ error: "invalid credentials" });

  const token = createToken({ sub: user.id, username: user.username, rol: user.rol });
  res.json({ token, user: { id: user.id, username: user.username, rol: user.rol } });
});

app.get("/auth/me", authMiddleware, async (req, res) => {
  const user = (req as any).user as AuthPayload;
  res.json({ user });
});

// Usuarios (solo admin)
app.get("/users", authMiddleware, requireRole(["admin"]), async (_req, res) => {
  const users = await prisma.usuario.findMany({
    orderBy: { id: "asc" },
    select: { id: true, username: true, rol: true, createdAt: true, updatedAt: true },
  });
  res.json(users);
});

app.post("/users", authMiddleware, requireRole(["admin"]), async (req, res) => {
  const { username, password, rol = "user" } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "username and password are required" });
  }
  try {
    const password_hash = await bcrypt.hash(password, 10);
    const user = await prisma.usuario.create({
      data: { username, password_hash, rol },
      select: { id: true, username: true, rol: true, createdAt: true },
    });
    res.status(201).json(user);
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res.status(409).json({ error: "username already exists" });
    }
    console.error(error);
    res.status(500).json({ error: "failed to create user" });
  }
});

app.patch("/users/:id", authMiddleware, requireRole(["admin"]), async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "invalid id" });

  const { username, password, rol } = req.body as {
    username?: string;
    password?: string;
    rol?: string;
  };

  if (!username && !password && !rol) {
    return res.status(400).json({ error: "nothing to update" });
  }

  const data: any = {
    ...(username ? { username } : {}),
    ...(rol ? { rol } : {}),
  };

  if (password) {
    data.password_hash = await bcrypt.hash(password, 10);
  }

  try {
    const updated = await prisma.usuario.update({
      where: { id },
      data,
      select: { id: true, username: true, rol: true, createdAt: true, updatedAt: true },
    });
    res.json(updated);
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res.status(409).json({ error: "username already exists" });
    }
    if (error?.code === "P2025") {
      return res.status(404).json({ error: "user not found" });
    }
    console.error(error);
    res.status(500).json({ error: "failed to update user" });
  }
});

app.delete("/users/:id", authMiddleware, requireRole(["admin"]), async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "invalid id" });
  try {
    await prisma.usuario.delete({ where: { id } });
    res.status(204).send();
  } catch (error: any) {
    if (error?.code === "P2025") {
      return res.status(404).json({ error: "user not found" });
    }
    console.error(error);
    res.status(500).json({ error: "failed to delete user" });
  }
});

// CRUD para piezas (tabla pieza)
app.get("/parts", authMiddleware, async (req, res) => {
  try {
    const search = String((req.query.search as string | undefined) ?? "").trim();
    const numeric = Number(search);
    const isNumericSearch = !Number.isNaN(numeric);

    const where = search
      ? {
          OR: [
            { codigo_referencia: { contains: search } },
            { nombre_pieza: { contains: search } },
            { tipo_pieza: { contains: search } },
            { estado: { contains: search } },
            { motor: { contains: search } },
            { transmision: { contains: search } },
            { descripcion: { contains: search } },
            { vehiculo: { vin: { contains: search } } },
            { vehiculo: { marca: { contains: search } } },
            { vehiculo: { modelo: { contains: search } } },
            ...(isNumericSearch ? [{ vehiculo: { anio: numeric } }] : []),
            { ubicacion_rel: { bloque: { contains: search } } },
            { ubicacion_rel: { estante: { contains: search } } },
          ],
        }
      : {};

    const parts = await prisma.pieza.findMany({
      where,
      orderBy: { id: "desc" },
      include: {
        vehiculo: true,
        ubicacion_rel: true,
      },
    });
    res.json(parts);
  } catch (error: any) {
    console.error("GET /parts error", error);
    res.status(500).json({ error: error?.message ?? "failed to fetch parts" });
  }
});

// Historial de movimientos de inventario (autenticado)
app.get("/parts/:id/movements", authMiddleware, async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "invalid id" });
  try {
    const movements = await prisma.movimientoInventario.findMany({
      where: { piezaId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        usuario: { select: { id: true, username: true } },
      },
    });
    res.json(movements);
  } catch (error) {
    console.error("GET /parts/:id/movements error", error);
    res.status(500).json({ error: "failed to fetch movements" });
  }
});

// Registrar entrada/salida de inventario (autenticado)
app.post("/parts/:id/movements", authMiddleware, async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "invalid id" });

  const { tipo, cantidad, nota } = req.body as { tipo?: string; cantidad?: number; nota?: string };
  if (!tipo || !["ENTRADA", "SALIDA"].includes(tipo)) return res.status(400).json({ error: "tipo inválido" });
  const qty = Number(cantidad ?? 0);
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) return res.status(400).json({ error: "cantidad inválida" });
  if (nota && nota.length > 500) return res.status(400).json({ error: "nota demasiado larga" });

  const user = (req as any).user as AuthPayload | undefined;

  try {
  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const part = await tx.pieza.findUnique({ where: { id } });
      if (!part) throw new Error("NOT_FOUND");

      if (tipo === "SALIDA" && part.stock < qty) {
        const err: any = new Error("STOCK_INSUFICIENTE");
        err.code = "STOCK_INSUFICIENTE";
        throw err;
      }

      const updated = await tx.pieza.update({
        where: { id },
        data: { stock: tipo === "ENTRADA" ? part.stock + qty : part.stock - qty },
      });

      const movement = await tx.movimientoInventario.create({
        data: {
          piezaId: id,
          usuarioId: user?.sub ?? null,
          tipo: tipo as any,
          cantidad: qty,
          nota: nota ?? null,
        },
      });

      return { movement, part: updated };
    });

    res.status(201).json(result);
  } catch (error: any) {
    if (error?.message === "NOT_FOUND") return res.status(404).json({ error: "part not found" });
    if (error?.code === "STOCK_INSUFICIENTE") return res.status(400).json({ error: "Stock insuficiente" });
    console.error("POST /parts/:id/movements error", error);
    res.status(500).json({ error: "failed to register movement" });
  }
});

// Búsqueda pública de piezas (sin autenticación)
app.get("/public/parts", async (req, res) => {
  try {
    const search = String((req.query.search as string | undefined) ?? "").trim();
    const numeric = Number(search);
    const isNumericSearch = !Number.isNaN(numeric);

    const where = search
      ? {
          OR: [
            { codigo_referencia: { contains: search } },
            { nombre_pieza: { contains: search } },
            { tipo_pieza: { contains: search } },
            { estado: { contains: search } },
            { motor: { contains: search } },
            { transmision: { contains: search } },
            { descripcion: { contains: search } },
            { vehiculo: { vin: { contains: search } } },
            { vehiculo: { marca: { contains: search } } },
            { vehiculo: { modelo: { contains: search } } },
            ...(isNumericSearch ? [{ vehiculo: { anio: numeric } }] : []),
            { ubicacion_rel: { bloque: { contains: search } } },
            { ubicacion_rel: { estante: { contains: search } } },
          ],
        }
      : {};

    const parts = await prisma.pieza.findMany({
      where,
      orderBy: { id: "desc" },
      take: 50,
      include: {
        vehiculo: true,
        ubicacion_rel: true,
      },
    });
    res.json(parts);
  } catch (error: any) {
    console.error("GET /public/parts error", error);
    res.status(500).json({ error: error?.message ?? "failed to fetch parts" });
  }
});

// Obtener pieza por código de referencia (para QR) - público
app.get("/parts/code/:code", async (req, res) => {
  const code = String(req.params.code || "");
  const part = await prisma.pieza.findFirst({
    where: { codigo_referencia: code },
    include: { vehiculo: true, ubicacion_rel: true },
  });
  if (!part) return res.status(404).json({ error: "part not found" });
  res.json(part);
});

app.post("/parts", authMiddleware, requireRole(["admin"]), async (req, res) => {
  const {
  name, // opcional
    tipo,
    estado,
    precio,
    ubicacion,
    vehiculo,
    ubicacionData,
    motor,
    transmision,
    descripcion,
    transmisionId,
    stock,
  } = req.body as {
    name?: string;
    tipo?: string | null;
    estado?: string | null;
    precio?: number | string | null;
    ubicacion?: string | null;
    vehiculo?: { vin?: string; marca?: string | null; modelo?: string | null; anio?: number | null } | null;
    ubicacionData?: { bloque?: string | null; estante?: string | null; descripcion?: string | null } | null;
    motor?: string | null;
    transmision?: string | null;
    descripcion?: string | null;
    transmisionId?: string | null;
    stock?: number | string | null;
  };

  try {
    // Validaciones básicas
    if (precio !== undefined && precio !== null && !isNonNegativeNumber(Number(precio))) {
      return res.status(400).json({ error: "precio debe ser un número positivo" });
    }
    if (stock !== undefined && stock !== null && (!Number.isFinite(Number(stock)) || Number(stock) < 0)) {
      return res.status(400).json({ error: "stock debe ser 0 o mayor" });
    }
    if (vehiculo?.anio !== undefined && vehiculo?.anio !== null && Number(vehiculo.anio) < 1900) {
      return res.status(400).json({ error: "año de vehículo inválido" });
    }
    if (vehiculo?.vin && vehiculo.vin.length < 5) {
      return res.status(400).json({ error: "VIN demasiado corto" });
    }

    let vehiculoId: number | undefined;
    if (vehiculo?.vin) {
      const { vin, marca, modelo, anio } = vehiculo;
      const upserted = await prisma.vehiculo.upsert({
        where: { vin },
        update: {
          ...(marca !== undefined ? { marca } : {}),
          ...(modelo !== undefined ? { modelo } : {}),
          ...(anio !== undefined ? { anio: anio ? Number(anio) : null } : {}),
        },
        create: {
          vin,
          marca: marca ?? null,
          modelo: modelo ?? null,
          anio: anio ? Number(anio) : null,
        },
      });
      vehiculoId = upserted.id;
    }

    let ubicacionId: number | undefined;
    if (ubicacionData && (ubicacionData.bloque || ubicacionData.estante || ubicacionData.descripcion)) {
      const created = await prisma.ubicacion.create({
        data: {
          bloque: ubicacionData.bloque ?? null,
          estante: ubicacionData.estante ?? null,
          descripcion: ubicacionData.descripcion ?? null,
        },
      });
      ubicacionId = created.id;
    }

    const generatedCode = await generateUniqueCode();

    const data = {
      nombre_pieza: name ?? tipo ?? "Pieza",
      codigo_referencia: generatedCode,
      tipo_pieza: tipo ?? null,
      estado: estado ?? "disponible",
      precio: precio !== undefined && precio !== null ? Number(precio) : undefined,
      ubicacion: ubicacion ?? null,
      motor: motor ?? null,
      transmision: transmision ?? null,
    descripcion: descripcion ?? null,
    transmision_id: transmisionId ?? null,
      ...(vehiculoId ? { vehiculo: { connect: { id: vehiculoId } } } : {}),
      ...(ubicacionId ? { ubicacion_rel: { connect: { id: ubicacionId } } } : {}),
    };

    const part = await prisma.pieza.create({
      data: data as any,
      include: { vehiculo: true, ubicacion_rel: true },
    });
    res.status(201).json(part);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "failed to create part" });
  }
});

app.put("/parts/:id", authMiddleware, requireRole(["admin"]), async (req, res) => {
  const id = Number(req.params.id);
  const {
    name,
    codigoReferencia,
    tipo,
    estado,
    precio,
    ubicacion,
    vehiculo,
    ubicacionData,
    motor,
    transmision,
    descripcion,
    transmisionId,
    stock,
  } = req.body as any;

  if (Number.isNaN(id)) {
    return res.status(400).json({ error: "invalid id" });
  }

  let vehiculoConnect: any = {};
  if (vehiculo !== undefined) {
    if (vehiculo?.vin) {
      const upserted = await prisma.vehiculo.upsert({
        where: { vin: vehiculo.vin },
        update: {
          ...(vehiculo.marca !== undefined ? { marca: vehiculo.marca } : {}),
          ...(vehiculo.modelo !== undefined ? { modelo: vehiculo.modelo } : {}),
          ...(vehiculo.anio !== undefined ? { anio: vehiculo.anio ? Number(vehiculo.anio) : null } : {}),
        },
        create: {
          vin: vehiculo.vin,
          marca: vehiculo.marca ?? null,
          modelo: vehiculo.modelo ?? null,
          anio: vehiculo.anio ? Number(vehiculo.anio) : null,
        },
      });
      vehiculoConnect = { vehiculo: { connect: { id: upserted.id } } };
    } else {
      vehiculoConnect = { vehiculo: { disconnect: true } };
    }
  }

  let ubicacionConnect: any = {};
  if (ubicacionData !== undefined) {
    if (ubicacionData && (ubicacionData.bloque || ubicacionData.estante || ubicacionData.descripcion)) {
      const created = await prisma.ubicacion.create({
        data: {
          bloque: ubicacionData.bloque ?? null,
          estante: ubicacionData.estante ?? null,
          descripcion: ubicacionData.descripcion ?? null,
        },
      });
      ubicacionConnect = { ubicacion_rel: { connect: { id: created.id } } };
    } else {
      ubicacionConnect = { ubicacion_rel: { disconnect: true } };
    }
  }

  const data = {
    ...(name !== undefined ? { nombre_pieza: name } : {}),
    ...(codigoReferencia !== undefined ? { codigo_referencia: codigoReferencia } : {}),
    ...(tipo !== undefined ? { tipo_pieza: tipo } : {}),
    ...(estado !== undefined ? { estado } : {}),
  ...(motor !== undefined ? { motor } : {}),
  ...(transmision !== undefined ? { transmision } : {}),
  ...(descripcion !== undefined ? { descripcion } : {}),
  ...(transmisionId !== undefined ? { transmision_id: transmisionId } : {}),
    ...(ubicacion !== undefined ? { ubicacion } : {}),
    ...(precio !== undefined ? { precio: Number(precio) } : {}),
    ...(stock !== undefined ? { stock: Math.max(0, Number(stock)) } : {}),
    ...vehiculoConnect,
    ...ubicacionConnect,
  };

  try {
    const updated = await prisma.pieza.update({
      where: { id },
      data: data as any,
    });
    res.json(updated);
  } catch (error) {
    res.status(404).json({ error: "part not found" });
  }
});

app.delete("/parts/:id", authMiddleware, requireRole(["admin"]), async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: "invalid id" });
  }

  try {
    await prisma.pieza.delete({ where: { id } });
    res.status(204).send();
  } catch (error) {
    res.status(404).json({ error: "part not found" });
  }
});

if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`);
  });
}

export default app;
