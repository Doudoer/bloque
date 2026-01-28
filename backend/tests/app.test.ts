/// <reference types="jest" />

import { execSync } from "node:child_process";
import request from "supertest";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const TEST_DB = "file:./dev.test.db";
process.env.DATABASE_URL = TEST_DB;
process.env.JWT_SECRET = "test-secret";
process.env.NODE_ENV = "test";

let prisma: PrismaClient;
let app: any;

// Asegurar base de datos de prueba y datos mínimos
beforeAll(async () => {
  execSync("npx prisma db push --force-reset --skip-generate", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: TEST_DB },
  });

  const prismaModule = await import("../src/prisma");
  prisma = prismaModule.default as PrismaClient;
  const appModule = await import("../src/server");
  app = appModule.default;

  // Limpiar datos
  await prisma.movimientoInventario.deleteMany();
  await prisma.pieza.deleteMany();
  await prisma.ubicacion.deleteMany();
  await prisma.vehiculo.deleteMany();
  await prisma.usuario.deleteMany();

  // Usuarios
  const adminHash = await bcrypt.hash("admin123", 10);
  await prisma.usuario.create({ data: { username: "admin", password_hash: adminHash, rol: "admin" } });

  // Vehículo y pieza de prueba
  const vehiculo = await prisma.vehiculo.create({ data: { vin: "TESTVIN123", marca: "Test", modelo: "Car", anio: 2020 } });
  await prisma.pieza.create({
    data: {
      vehiculo_id: vehiculo.id,
      nombre_pieza: "Pieza Demo",
      tipo_pieza: "motor",
      estado: "disponible",
      stock: 1,
    },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

const login = async () => {
  const res = await request(app).post("/auth/login").send({ username: "admin", password: "admin123" });
  expect(res.status).toBe(200);
  return res.body.token as string;
};

describe("Auth", () => {
  it("debe iniciar sesión con credenciales válidas", async () => {
    const res = await request(app).post("/auth/login").send({ username: "admin", password: "admin123" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user?.username).toBe("admin");
  });

  it("debe rechazar credenciales inválidas", async () => {
    const res = await request(app).post("/auth/login").send({ username: "admin", password: "wrong" });
    expect(res.status).toBe(401);
  });
});

describe("Movimientos de inventario", () => {
  it("rechaza salida con stock insuficiente", async () => {
    const token = await login();
    const pieza = await prisma.pieza.findFirst({});
    expect(pieza).toBeTruthy();

    const res = await request(app)
      .post(`/parts/${pieza!.id}/movements`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tipo: "SALIDA", cantidad: 5 });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/stock/i);
  });

  it("registra entrada y actualiza stock", async () => {
    const token = await login();
    const pieza = await prisma.pieza.findFirst({});
    expect(pieza).toBeTruthy();

    const res = await request(app)
      .post(`/parts/${pieza!.id}/movements`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tipo: "ENTRADA", cantidad: 3, nota: "reposicion" });

    expect(res.status).toBe(201);
    expect(res.body.part.stock).toBe(pieza!.stock + 3);
  });
});
