import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function generateUniqueCode() {
	for (let i = 0; i < 10; i++) {
		const code = Math.floor(100000 + Math.random() * 900000).toString();
		const exists = await prisma.pieza.findFirst({ where: { codigo_referencia: code } });
		if (!exists) return code;
	}
	throw new Error("No se pudo generar un código único");
}

async function main() {
	const users = [
		{ username: "admin", password: "admin123", rol: "admin" },
		{ username: "user", password: "user123", rol: "user" },
	];

	for (const user of users) {
		const password_hash = await bcrypt.hash(user.password, 10);
		await prisma.usuario.upsert({
			where: { username: user.username },
			update: { password_hash, rol: user.rol },
			create: { username: user.username, password_hash, rol: user.rol },
		});
	}

	// Limpiar datos previos para tener registros de prueba determinísticos
	await prisma.movimientoInventario.deleteMany();
	await prisma.pieza.deleteMany();
	await prisma.ubicacion.deleteMany();
	await prisma.vehiculo.deleteMany();

	const vehiculos = [
		{ vin: "19XFB2F59CE000001", marca: "Honda", modelo: "Civic", anio: 2012 },
		{ vin: "1FTFW1E55JKF00002", marca: "Ford", modelo: "F-150", anio: 2018 },
		{ vin: "3GCNKNEH5FG100003", marca: "Chevrolet", modelo: "Silverado", anio: 2015 },
		{ vin: "1HGCM82633A000004", marca: "Honda", modelo: "Accord", anio: 2003 },
		{ vin: "5YJ3E1EA7HF000005", marca: "Tesla", modelo: "Model 3", anio: 2017 },
	];

	const vehiculoMap: Record<string, number> = {};
	for (const v of vehiculos) {
		const upserted = await prisma.vehiculo.upsert({
			where: { vin: v.vin },
			update: { marca: v.marca, modelo: v.modelo, anio: v.anio },
			create: v,
		});
		vehiculoMap[v.vin] = upserted.id;
	}

	const ubicaciones = [
		{ bloque: "A", estante: "1", descripcion: "Motores y short blocks" },
		{ bloque: "B", estante: "2", descripcion: "Transmisiones automáticas" },
		{ bloque: "C", estante: "3", descripcion: "Carrocería y puertas" },
		{ bloque: "D", estante: "1", descripcion: "Eléctrico / baterías" },
	];
	const ubicacionIds: number[] = [];
	for (const u of ubicaciones) {
		const created = await prisma.ubicacion.create({ data: u });
		ubicacionIds.push(created.id);
	}

	const piezas = [
		{
			nombre_pieza: "Motor R18A1 1.8L",
			tipo_pieza: "motor",
			estado: "80-120k km",
			motor: "R18A1 1.8L",
			descripcion: "Motor completo con arnés, sin ECU. Compresión pareja.",
			precio: 1250,
			ubicacion: "Bloque A - Estante 1",
			vehiculoVin: "19XFB2F59CE000001",
			ubicacionIndex: 0,
			codigo: "QR0001",
			stock: 3,
		},
		{
			nombre_pieza: "Transmisión 10R80",
			tipo_pieza: "transmision",
			estado: "40-80k km",
			transmision: "10R80 automática",
			descripcion: "Caja probada, incluye convertidor de par.",
			precio: 1450,
			ubicacion: "Bloque B - Estante 2",
			vehiculoVin: "1FTFW1E55JKF00002",
			ubicacionIndex: 1,
			codigo: "QR0002",
			stock: 2,
		},
		{
			nombre_pieza: "Puerta delantera izquierda",
			tipo_pieza: "carroceria",
			estado: "0-40k km",
			descripcion: "Puerta con vidrio y riel intactos, color plata.",
			precio: 350,
			ubicacion: "Bloque C - Estante 3",
			vehiculoVin: "3GCNKNEH5FG100003",
			ubicacionIndex: 2,
			codigo: "QR0003",
			stock: 1,
		},
		{
			nombre_pieza: "Radiador aluminio",
			tipo_pieza: "enfriamiento",
			estado: "0-20k km",
			descripcion: "Radiador sin fugas, probado a presión.",
			precio: 180,
			ubicacion: "Bloque C - Estante 3",
			vehiculoVin: "1HGCM82633A000004",
			ubicacionIndex: 2,
			codigo: "QR0004",
			stock: 4,
		},
		{
			nombre_pieza: "Compresor A/C Denso",
			tipo_pieza: "ac",
			estado: "40-80k km",
			descripcion: "Incluye polea y clutch, sin fugas.",
			precio: 220,
			ubicacion: "Bloque B - Estante 2",
			vehiculoVin: "19XFB2F59CE000001",
			ubicacionIndex: 1,
			codigo: "QR0005",
			stock: 0,
		},
		{
			nombre_pieza: "Puerta trasera derecha",
			tipo_pieza: "carroceria",
			estado: "0-40k km",
			descripcion: "Color blanco, incluye panel interior.",
			precio: 320,
			ubicacion: "Bloque C - Estante 3",
			vehiculoVin: "1FTFW1E55JKF00002",
			ubicacionIndex: 2,
			codigo: "QR0006",
			stock: 5,
		},
		{
			nombre_pieza: "Batería HV módulo",
			tipo_pieza: "electrico",
			estado: "0-20k km",
			descripcion: "Módulo de batería HV, capacidad >90%",
			precio: 900,
			ubicacion: "Bloque D - Estante 1",
			vehiculoVin: "5YJ3E1EA7HF000005",
			ubicacionIndex: 3,
			codigo: "QR0007",
			stock: 2,
		},
		{
			nombre_pieza: "Caja de dirección",
			tipo_pieza: "direccion",
			estado: "80-120k km",
			descripcion: "Sin fugas, juego mínimo.",
			precio: 260,
			ubicacion: "Bloque B - Estante 2",
			vehiculoVin: "3GCNKNEH5FG100003",
			ubicacionIndex: 1,
			codigo: "QR0008",
			stock: 3,
		},
		{
			nombre_pieza: "Faro LED izquierdo",
			tipo_pieza: "iluminacion",
			estado: "0-20k km",
			descripcion: "Housing intacto, arnés original.",
			precio: 280,
			ubicacion: "Bloque C - Estante 3",
			vehiculoVin: "5YJ3E1EA7HF000005",
			ubicacionIndex: 2,
			codigo: "QR0009",
			stock: 1,
		},
		{
			nombre_pieza: "Eje trasero",
			tipo_pieza: "suspension",
			estado: "80-120k km",
			descripcion: "Eje completo con pernos, sin juego.",
			precio: 500,
			ubicacion: "Bloque A - Estante 1",
			vehiculoVin: "1FTFW1E55JKF00002",
			ubicacionIndex: 0,
			codigo: "QR0010",
			stock: 0,
		},
	];

	for (const pieza of piezas) {
		const codigo_referencia = pieza.codigo ?? (await generateUniqueCode());
		const vehiculoId = vehiculoMap[pieza.vehiculoVin];
		const ubicacionId = ubicacionIds[pieza.ubicacionIndex];
		if (!vehiculoId || !ubicacionId) {
			throw new Error(`Faltan relaciones para la pieza ${pieza.nombre_pieza}`);
		}
		await prisma.pieza.create({
			data: {
				nombre_pieza: pieza.nombre_pieza,
				tipo_pieza: pieza.tipo_pieza,
				estado: pieza.estado,
				motor: pieza.motor ?? null,
				transmision: pieza.transmision ?? null,
				descripcion: pieza.descripcion ?? null,
				precio: pieza.precio,
				ubicacion: pieza.ubicacion,
				codigo_referencia,
				stock: pieza.stock ?? 0,
				vehiculo: { connect: { id: vehiculoId } },
				ubicacion_rel: { connect: { id: ubicacionId } },
			},
		});
	}

	console.log("Seed completado: usuarios, vehiculos, ubicaciones y piezas de ejemplo creados");
}

main()
	.catch((e) => {
		console.error(e);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
