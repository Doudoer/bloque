import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { ThemeToggle } from "./components/ThemeToggle";
import { ProductCard } from "./components/ProductCard";

type User = { id: number; username: string; rol: string };
type UserWithMeta = User & { createdAt?: string; updatedAt?: string };

const API_URL = (() => {
  const envUrl = (import.meta as any).env?.VITE_API_URL as string | undefined;
  if (envUrl) return envUrl;
  if (typeof window !== "undefined" && window.location?.hostname) {
    return `http://${window.location.hostname}:4000`;
  }
  return "http://localhost:4000";
})();
const INACTIVITY_MS = 10 * 60 * 1000; // 10 minutos

function App() {
  const [search, setSearch] = useState("");
  const [qrValue, setQrValue] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showUsersPanel, setShowUsersPanel] = useState(false);
  const [users, setUsers] = useState<UserWithMeta[]>([]);
  const [usersBusy, setUsersBusy] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("user");
  const [showNewPartModal, setShowNewPartModal] = useState(false);
  const [showManagePartsModal, setShowManagePartsModal] = useState(false);
  const [showAvailableModal, setShowAvailableModal] = useState(false);
  const [inventoryMenuOpen, setInventoryMenuOpen] = useState(false);
  const [showPartDetailModal, setShowPartDetailModal] = useState(false);
  const [showEditPartModal, setShowEditPartModal] = useState(false);
  const [parts, setParts] = useState<any[]>([]);
  const [selectedPart, setSelectedPart] = useState<any | null>(null);
  const [partsBusy, setPartsBusy] = useState(false);
  const [liveResults, setLiveResults] = useState<any[]>([]);
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [partTipo, setPartTipo] = useState("");
  const [partMillas, setPartMillas] = useState("1000-50000");
  const [partVin, setPartVin] = useState("");
  const [partMarca, setPartMarca] = useState("");
  const [partModelo, setPartModelo] = useState("");
  const [partAnio, setPartAnio] = useState("");
  const [partBloque, setPartBloque] = useState("");
  const [partEstante, setPartEstante] = useState("");
  const [vinBusy, setVinBusy] = useState(false);
  const [partMotor, setPartMotor] = useState("");
  const [partTransmision, setPartTransmision] = useState("MT");
  const [partTransmisionId, setPartTransmisionId] = useState("");
  const [partDescripcion, setPartDescripcion] = useState("");
  const [qrImage, setQrImage] = useState<string>("");

  // Campos para edición de piezas
  const [editTipo, setEditTipo] = useState("");
  const [editMillas, setEditMillas] = useState("1000-50000");
  const [editVin, setEditVin] = useState("");
  const [editMarca, setEditMarca] = useState("");
  const [editModelo, setEditModelo] = useState("");
  const [editAnio, setEditAnio] = useState("");
  const [editMotor, setEditMotor] = useState("");
  const [editTransmision, setEditTransmision] = useState("MT");
  const [editTransmisionId, setEditTransmisionId] = useState("");
  const [editDescripcion, setEditDescripcion] = useState("");
  const [editBloque, setEditBloque] = useState("");
  const [editEstante, setEditEstante] = useState("");
  const [lastActive, setLastActive] = useState<number>(() => Date.now());
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [movementTipo, setMovementTipo] = useState<"ENTRADA" | "SALIDA">("ENTRADA");
  const [movementCantidad, setMovementCantidad] = useState("1");
  const [movementNota, setMovementNota] = useState("");
  const [movementHistory, setMovementHistory] = useState<any[]>([]);
  const [movementHistoryBusy, setMovementHistoryBusy] = useState(false);
  const [movementSubmitBusy, setMovementSubmitBusy] = useState(false);
  const [availableParts, setAvailableParts] = useState<any[]>([]);
  const [availableBusy, setAvailableBusy] = useState(false);
  const [availableError, setAvailableError] = useState<string | null>(null);
  const inventoryMenuRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = useMemo(() => user?.rol === "admin", [user]);

  useEffect(() => {
    if (!inventoryMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (inventoryMenuRef.current && !inventoryMenuRef.current.contains(e.target as Node)) {
        setInventoryMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [inventoryMenuOpen]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!search.trim()) {
      setFeedback("Ingresa un término para buscar");
      return;
    }
    setPartsBusy(true);
    setFeedback(null);
    try {
      const endpoint = token
        ? `${API_URL}/parts?search=${encodeURIComponent(search)}`
        : `${API_URL}/public/parts?search=${encodeURIComponent(search)}`;
      const resp = await fetch(endpoint, token ? { headers: { ...authHeaders } } : undefined);
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudieron buscar piezas");
      const data = await resp.json();
      setParts(data);
      if (data.length === 1) {
        setSelectedPart(data[0]);
        setShowPartDetailModal(true);
        setFeedback("Pieza encontrada");
      } else {
        setShowManagePartsModal(true);
        setFeedback(data.length ? `Resultados: ${data.length}` : "Sin resultados para tu búsqueda");
      }
    } catch (error: any) {
      setFeedback(error.message || "Error al buscar");
    } finally {
      setPartsBusy(false);
    }
  };

  const handleQrPaste = () => {
    handleQrSearch();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setFeedback("Usuario y contraseña son requeridos");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!resp.ok) {
        const msg = (await resp.json().catch(() => ({}))).error || "Credenciales inválidas";
        throw new Error(msg);
      }
      const data = await resp.json();
      setToken(data.token);
      setUser(data.user);
      localStorage.setItem("auth_token", data.token);
      localStorage.setItem("auth_user", JSON.stringify(data.user));
      setLastActive(Date.now());
      setFeedback("Sesión iniciada, redirigiendo al panel...");
    } catch (error: any) {
      setFeedback(error.message || "Error al iniciar sesión");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setFeedback("Sesión cerrada");
    setShowUsersPanel(false);
    setUsers([]);
    localStorage.removeItem("auth_token");
    localStorage.removeItem("auth_user");
  };

  // Restaurar sesión desde localStorage al cargar
  useEffect(() => {
    const savedToken = localStorage.getItem("auth_token");
    const savedUser = localStorage.getItem("auth_user");
    if (savedToken && savedUser) {
      try {
        const parsedUser = JSON.parse(savedUser) as User;
        setToken(savedToken);
        setUser(parsedUser);
        setLastActive(Date.now());
      } catch {
        localStorage.removeItem("auth_token");
        localStorage.removeItem("auth_user");
      }
    }
  }, []);

  // Verificar token con /auth/me al tener token restaurado
  useEffect(() => {
    const verify = async () => {
      if (!token) return;
      try {
        const resp = await fetch(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
        if (!resp.ok) throw new Error();
      } catch {
        handleLogout();
      }
    };
    verify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Cerrar modal de login al autenticarse
  useEffect(() => {
    if (token) setShowLoginModal(false);
  }, [token]);

  // Inactividad: cerrar sesión tras 10 minutos sin actividad
  useEffect(() => {
    const onActivity = () => setLastActive(Date.now());
    window.addEventListener("mousemove", onActivity);
    window.addEventListener("keydown", onActivity);
    const interval = window.setInterval(() => {
      if (token && Date.now() - lastActive > INACTIVITY_MS) {
        setFeedback("Sesión cerrada por inactividad");
        handleLogout();
      }
    }, 30 * 1000);
    return () => {
      window.removeEventListener("mousemove", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, lastActive]);

  useEffect(() => {
    if (partTipo !== "motor") setPartMotor("");
    if (partTipo !== "transmision") {
      setPartTransmision("MT");
      setPartTransmisionId("");
    }
  }, [partTipo]);

  useEffect(() => {
    if (editTipo !== "motor") setEditMotor("");
    if (editTipo !== "transmision") {
      setEditTransmision("MT");
      setEditTransmisionId("");
    }
  }, [editTipo]);

  useEffect(() => {
    const generate = async () => {
      if (!selectedPart?.codigo_referencia) {
        setQrImage("");
        return;
      }
      try {
        const dataUrl = await QRCode.toDataURL(selectedPart.codigo_referencia, {
          margin: 1,
          width: 240,
          errorCorrectionLevel: "M",
        });
        setQrImage(dataUrl);
      } catch {
        setQrImage("");
      }
    };
    generate();
  }, [selectedPart]);

  useEffect(() => {
    if (showPartDetailModal && selectedPart?.id && token) {
      loadMovements(selectedPart.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPartDetailModal, selectedPart?.id, token]);

  useEffect(() => {
    if (token) {
      loadAvailableParts();
    } else {
      setAvailableParts([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const authHeaders = useMemo<Record<string, string>>(
    () => (token ? { Authorization: `Bearer ${token}` } : ({} as Record<string, string>)),
    [token]
  );

  // Búsqueda en tiempo real (marca / modelo / año / código)
  useEffect(() => {
    const term = search.trim();
    if (!term || term.length < 2) {
      setLiveResults([]);
      setLiveError(null);
      return;
    }

    const controller = new AbortController();
    const fetchLive = async () => {
      setLiveBusy(true);
      setLiveError(null);
      try {
        const endpoint = token
          ? `${API_URL}/parts?search=${encodeURIComponent(term)}`
          : `${API_URL}/public/parts?search=${encodeURIComponent(term)}`;
        const resp = await fetch(endpoint, token ? { headers: { ...authHeaders }, signal: controller.signal } : { signal: controller.signal });
        if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudo buscar");
        const data = await resp.json();
        setLiveResults(data.slice(0, 8));
      } catch (error: any) {
        if (error.name === "AbortError") return;
        setLiveError(error.message || "Error en la búsqueda");
      } finally {
        setLiveBusy(false);
      }
    };

    const timeout = setTimeout(fetchLive, 300);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [search, token, authHeaders]);

  const loadUsers = async () => {
    if (!token) return;
    setUsersBusy(true);
    try {
      const resp = await fetch(`${API_URL}/users`, { headers: { ...authHeaders } });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudieron cargar usuarios");
      const data = await resp.json();
      setUsers(data);
    } catch (error: any) {
      setFeedback(error.message || "Error al cargar usuarios");
    } finally {
      setUsersBusy(false);
    }
  };

  const loadParts = async () => {
    if (!token) return;
    setPartsBusy(true);
    try {
      const resp = await fetch(`${API_URL}/parts`, { headers: { ...authHeaders } });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudieron cargar piezas");
      const data = await resp.json();
      setParts(data);
    } catch (error: any) {
      setFeedback(error.message || "Error al cargar piezas");
    } finally {
      setPartsBusy(false);
    }
  };

  const loadAvailableParts = async () => {
    if (!token) return;
    setAvailableBusy(true);
    setAvailableError(null);
    try {
      const resp = await fetch(`${API_URL}/parts`, { headers: { ...authHeaders } });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudieron cargar existencias");
      const data = await resp.json();
      setAvailableParts(data);
    } catch (error: any) {
      setAvailableError(error.message || "Error al cargar existencias");
    } finally {
      setAvailableBusy(false);
    }
  };

  const loadMovements = async (partId: number) => {
    if (!token) return;
    setMovementHistoryBusy(true);
    try {
      const resp = await fetch(`${API_URL}/parts/${partId}/movements`, { headers: { ...authHeaders } });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudieron cargar movimientos");
      const data = await resp.json();
      setMovementHistory(data);
    } catch (error: any) {
      setFeedback(error.message || "Error al cargar movimientos");
    } finally {
      setMovementHistoryBusy(false);
    }
  };

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPart) return;
    const qty = Number(movementCantidad);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) {
      setFeedback("Cantidad inválida (usa números enteros positivos)");
      return;
    }
    setMovementSubmitBusy(true);
    try {
      const resp = await fetch(`${API_URL}/parts/${selectedPart.id}/movements`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ tipo: movementTipo, cantidad: qty, nota: movementNota || null }),
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudo registrar el movimiento");
      const { part } = await resp.json();
  setSelectedPart((prev: any) => (prev && prev.id === part.id ? { ...prev, stock: part.stock } : prev));
      setFeedback("Movimiento registrado");
      setShowMovementModal(false);
      await loadMovements(selectedPart.id);
    } catch (error: any) {
      setFeedback(error.message || "Error al registrar movimiento");
    } finally {
      setMovementSubmitBusy(false);
    }
  };

  const handleCreatePart = async (e: React.FormEvent) => {
    e.preventDefault();
    // Validaciones mínimas en UI
    if (!partTipo.trim()) {
      setFeedback("Selecciona un tipo de pieza");
      return;
    }
    if (partVin && partVin.trim().length < 5) {
      setFeedback("VIN demasiado corto");
      return;
    }
    if (partAnio && Number(partAnio) < 1900) {
      setFeedback("Año inválido");
      return;
    }
    setPartsBusy(true);
    try {
      const payload = {
        tipo: partTipo || null,
        estado: partMillas,
  motor: partTipo === "motor" ? partMotor || null : null,
  transmision: partTipo === "transmision" ? partTransmision || null : null,
  transmisionId: partTipo === "transmision" ? partTransmisionId || null : null,
        descripcion: partDescripcion || null,
        vehiculo: {
          vin: partVin || null,
          marca: partMarca || null,
          modelo: partModelo || null,
          anio: partAnio ? Number(partAnio) : null,
        },
        ubicacionData: {
          bloque: partBloque || null,
          estante: partEstante || null,
        },
      };

      const resp = await fetch(`${API_URL}/parts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudo crear la pieza");
      const created = await resp.json();
      setFeedback("Pieza creada");
      setPartTipo("");
      setPartMillas("1000-50000");
      setPartMotor("");
      setPartTransmision("MT");
  setPartTransmisionId("");
      setPartDescripcion("");
      setPartVin("");
      setPartMarca("");
      setPartModelo("");
      setPartAnio("");
      setPartBloque("");
      setPartEstante("");
      await loadParts();
      setShowNewPartModal(false);
      setSelectedPart(created);
      setShowPartDetailModal(true);
    } catch (error: any) {
      setFeedback(error.message || "Error al crear pieza");
    } finally {
      setPartsBusy(false);
    }
  };

  const handleDecodeVin = async () => {
    if (!partVin) {
      setFeedback("Ingresa un VIN para consultar");
      return;
    }
    setVinBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(partVin)}?format=json`);
      if (!resp.ok) throw new Error("No se pudo consultar el VIN");
      const data = await resp.json();
      const decoded = data?.Results?.[0] ?? {};
      setPartMarca(decoded.Make || partMarca);
      setPartModelo(decoded.Model || partModelo);
      setPartAnio(decoded.ModelYear || partAnio);
      if (partTipo === "motor" && decoded.DisplacementL) {
        setPartMotor(String(decoded.DisplacementL));
      }
      setFeedback("VIN decodificado");
    } catch (error: any) {
      setFeedback(error.message || "Error al decodificar VIN");
    } finally {
      setVinBusy(false);
    }
  };

  const handleDeletePart = async (id: number) => {
    setPartsBusy(true);
    try {
      const resp = await fetch(`${API_URL}/parts/${id}`, {
        method: "DELETE",
        headers: { ...authHeaders },
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudo eliminar");
      await loadParts();
      setFeedback("Pieza eliminada");
    } catch (error: any) {
      setFeedback(error.message || "Error al eliminar pieza");
    } finally {
      setPartsBusy(false);
    }
  };

  const handleQrSearch = async (value?: string) => {
    const code = (value ?? qrValue).trim();
    if (!code) {
      setFeedback("Captura o pega un QR primero");
      return;
    }
    setPartsBusy(true);
    try {
      const resp = await fetch(`${API_URL}/parts/code/${encodeURIComponent(code)}`);
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se encontró pieza para este QR");
      const part = await resp.json();
      setSelectedPart(part);
      setShowPartDetailModal(true);
      setFeedback("Pieza encontrada por QR");
    } catch (error: any) {
      setFeedback(error.message || "No se encontró pieza para este QR");
    } finally {
      setPartsBusy(false);
    }
  };

  const handleQrFile = async (file: File | null) => {
    if (!file) return;
    setPartsBusy(true);
    setFeedback(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("No se pudo leer la imagen"));
        reader.readAsDataURL(file);
      });

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("No se pudo cargar la imagen"));
        image.src = dataUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No se pudo procesar la imagen");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, canvas.width, canvas.height);
      if (!code?.data) throw new Error("No se pudo leer el QR de la imagen");

      setQrValue(code.data);
      await handleQrSearch(code.data);
    } catch (error: any) {
      setFeedback(error.message || "No se pudo leer el QR");
    } finally {
      setPartsBusy(false);
    }
  };

  const handlePrintQr = () => {
    if (!selectedPart || !qrImage) return;
    const win = window.open("", "_blank", "width=420,height=560");
    if (!win) return;
    const vin = selectedPart.vehiculo?.vin ?? "-";
    const vinMasked = vin === "-" ? "-" : `${vin.slice(0, 8)}********`;
    const html = `
      <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; display: flex; flex-direction: column; align-items: center; margin: 16px; }
            .card { border: 1px solid #ccc; padding: 18px; border-radius: 12px; text-align: center; width: 320px; }
            img { width: 220px; height: 220px; }
            h2 { margin: 8px 0 6px; font-size: 22px; }
            p { margin: 4px 0; font-size: 14px; }
            .muted { color: #555; }
          </style>
        </head>
        <body>
          <div class="card">
            <img src="${qrImage}" alt="QR" />
            <h2>Código: ${selectedPart.codigo_referencia ?? "-"}</h2>
            <p>${selectedPart.tipo_pieza ?? "Pieza"}</p>
            <p>VIN: ${vinMasked}</p>
            <p>${selectedPart.vehiculo?.marca ?? ""} ${selectedPart.vehiculo?.modelo ?? ""} ${selectedPart.vehiculo?.anio ?? ""}</p>
            <p>${selectedPart.descripcion ?? ""}</p>
            <p class="muted">Ubicación: ${selectedPart.ubicacion_rel?.bloque ?? "-"} / ${selectedPart.ubicacion_rel?.estante ?? "-"}</p>
          </div>
        </body>
      </html>`;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  const handleOpenDetail = (part: any) => {
    setSelectedPart(part);
    setShowPartDetailModal(true);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleOpenEdit = (part: any) => {
    setSelectedPart(part);
    setEditTipo(part.tipo_pieza || "");
    setEditMillas(part.estado || "1000-50000");
    setEditVin(part.vehiculo?.vin || "");
    setEditMarca(part.vehiculo?.marca || "");
    setEditModelo(part.vehiculo?.modelo || "");
    setEditAnio(part.vehiculo?.anio?.toString?.() || "");
    setEditMotor(part.motor || "");
  setEditTransmision(part.transmision || "MT");
  setEditTransmisionId(part.transmision_id || "");
    setEditDescripcion(part.descripcion || "");
    setEditBloque(part.ubicacion_rel?.bloque || "");
    setEditEstante(part.ubicacion_rel?.estante || "");
    setShowEditPartModal(true);
  };

  const handleUpdatePart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPart) return;
    if (editVin && editVin.trim().length < 5) {
      setFeedback("VIN demasiado corto");
      return;
    }
    if (editAnio && Number(editAnio) < 1900) {
      setFeedback("Año inválido");
      return;
    }
    setPartsBusy(true);
    try {
      const payload = {
        tipo: editTipo || null,
        estado: editMillas,
        motor: editTipo === "motor" ? editMotor || null : null,
  transmision: editTipo === "transmision" ? editTransmision || null : null,
  transmisionId: editTipo === "transmision" ? editTransmisionId || null : null,
        descripcion: editDescripcion || null,
        vehiculo: editVin
          ? {
              vin: editVin,
              marca: editMarca || null,
              modelo: editModelo || null,
              anio: editAnio ? Number(editAnio) : null,
            }
          : null,
        ubicacionData: editBloque || editEstante ? { bloque: editBloque || null, estante: editEstante || null } : null,
      };

      const resp = await fetch(`${API_URL}/parts/${selectedPart.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudo actualizar la pieza");
      setFeedback("Pieza actualizada");
      await loadParts();
      setShowEditPartModal(false);
      setSelectedPart(null);
    } catch (error: any) {
      setFeedback(error.message || "Error al actualizar pieza");
    } finally {
      setPartsBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername || !newPassword) {
      setFeedback("Usuario y contraseña son requeridos");
      return;
    }
    setUsersBusy(true);
    try {
      const resp = await fetch(`${API_URL}/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ username: newUsername, password: newPassword, rol: newRole }),
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudo crear usuario");
      setNewUsername("");
      setNewPassword("");
      setNewRole("user");
      await loadUsers();
      setFeedback("Usuario creado");
    } catch (error: any) {
      setFeedback(error.message || "Error al crear usuario");
    } finally {
      setUsersBusy(false);
    }
  };

  const handleUpdateRole = async (id: number, rol: string) => {
    setUsersBusy(true);
    try {
      const resp = await fetch(`${API_URL}/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ rol }),
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudo actualizar");
      await loadUsers();
      setFeedback("Rol actualizado");
    } catch (error: any) {
      setFeedback(error.message || "Error al actualizar rol");
    } finally {
      setUsersBusy(false);
    }
  };

  const handleDeleteUser = async (id: number) => {
    setUsersBusy(true);
    try {
      const resp = await fetch(`${API_URL}/users/${id}`, {
        method: "DELETE",
        headers: { ...authHeaders },
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error || "No se pudo eliminar");
      await loadUsers();
      setFeedback("Usuario eliminado");
    } catch (error: any) {
      setFeedback(error.message || "Error al eliminar usuario");
    } finally {
      setUsersBusy(false);
    }
  };

  const detailModal =
    showPartDetailModal && selectedPart ? (
      <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-3 py-6">
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowPartDetailModal(false)} />
        <div className="relative w-full max-w-3xl bg-white border border-slate-200 shadow-2xl rounded-xl md:rounded-2xl p-4 md:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto dark:bg-slate-900 dark:border-slate-800">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Detalle de pieza</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">Código: {selectedPart.codigo_referencia ?? "-"}</p>
            </div>
            <div className="flex gap-2">
              {isAdmin && (
                <button
                  onClick={() => {
                    setMovementTipo("ENTRADA");
                    setMovementCantidad("1");
                    setMovementNota("");
                    setShowMovementModal(true);
                  }}
                  className="rounded-xl border border-green-200 px-3 py-1.5 text-sm font-semibold text-green-700 hover:bg-green-50 dark:border-green-700 dark:text-green-200 dark:hover:bg-green-900/30"
                >
                  Movimiento
                </button>
              )}
              {isAdmin && (
                <button
                  onClick={() => {
                    handleOpenEdit(selectedPart);
                    setShowPartDetailModal(false);
                  }}
                  className="rounded-xl border border-blue-200 px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-700 dark:text-blue-200 dark:hover:bg-blue-900/40"
                >
                  Editar
                </button>
              )}
              <button
                onClick={() => setShowPartDetailModal(false)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Cerrar
              </button>
            </div>
          </div>

          {qrImage && (
            <div className="flex flex-col md:flex-row md:items-center gap-4 border border-slate-100 rounded-xl p-4 bg-slate-50 dark:border-slate-800 dark:bg-slate-800">
              <img src={qrImage} alt="QR" className="w-40 h-40 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900" />
              <div className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Etiqueta QR</p>
                <p>Código: {selectedPart.codigo_referencia ?? "-"}</p>
                <p>VIN: {selectedPart.vehiculo?.vin ?? "-"}</p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handlePrintQr}
                    className="mt-2 rounded-lg bg-blue-600 text-white text-xs font-semibold px-3 py-1.5 shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus:ring-blue-900/50"
                  >
                    Imprimir etiqueta
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-3 text-sm text-slate-700">
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">Información básica</p>
              <p>Tipo: {selectedPart.tipo_pieza ?? "-"}</p>
              <p>Millas/estado: {selectedPart.estado ?? "-"}</p>
              <p>Descripción: {selectedPart.descripcion ?? "-"}</p>
              <p>Stock: {selectedPart.stock ?? 0}</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">Motor / Transmisión</p>
              {selectedPart.tipo_pieza === "motor" && <p>Motor: {selectedPart.motor ?? "-"}</p>}
              {selectedPart.tipo_pieza === "transmision" && <p>Transmisión: {selectedPart.transmision ?? "-"}</p>}
              {selectedPart.tipo_pieza === "transmision" && selectedPart.transmision_id && (
                <p>ID transmisión: {selectedPart.transmision_id}</p>
              )}
              {selectedPart.tipo_pieza !== "motor" && selectedPart.tipo_pieza !== "transmision" && (
                <>
                  {selectedPart.motor ? <p>Motor: {selectedPart.motor}</p> : null}
                  {selectedPart.transmision ? <p>Transmisión: {selectedPart.transmision}</p> : null}
                  {!selectedPart.motor && !selectedPart.transmision && <p className="text-slate-500">Sin datos específicos</p>}
                </>
              )}
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">Vehículo</p>
              <p>VIN: {selectedPart.vehiculo?.vin ?? "-"}</p>
              <p>Marca/Modelo: {selectedPart.vehiculo?.marca ?? "-"} {selectedPart.vehiculo?.modelo ?? ""}</p>
              <p>Año: {selectedPart.vehiculo?.anio ?? "-"}</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">Ubicación</p>
              <p>Bloque: {selectedPart.ubicacion_rel?.bloque ?? "-"}</p>
              <p>Estante: {selectedPart.ubicacion_rel?.estante ?? "-"}</p>
            </div>
          </div>

          {token && (
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <p className="font-semibold text-slate-900">Movimientos recientes</p>
                  <p className="text-xs text-slate-500">Entradas y salidas (máx. 50)</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => selectedPart?.id && loadMovements(selectedPart.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white"
                  >
                    Actualizar
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setMovementTipo("ENTRADA");
                        setMovementCantidad("1");
                        setMovementNota("");
                        setShowMovementModal(true);
                      }}
                      className="rounded-lg bg-blue-600 text-white text-xs font-semibold px-3 py-1.5 shadow-sm hover:bg-blue-700"
                    >
                      Registrar
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3 rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="grid grid-cols-5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-2">
                  <span>Fecha</span>
                  <span>Tipo</span>
                  <span>Cantidad</span>
                  <span>Usuario</span>
                  <span>Nota</span>
                </div>
                {movementHistoryBusy ? (
                  <div className="px-3 py-3 text-sm text-slate-600">Cargando movimientos...</div>
                ) : movementHistory.length === 0 ? (
                  <div className="px-3 py-3 text-sm text-slate-600">Sin movimientos registrados</div>
                ) : (
                  movementHistory.map((m) => (
                    <div key={m.id} className="grid grid-cols-5 text-xs text-slate-700 px-3 py-2 border-t border-slate-100">
                      <span>{new Date(m.createdAt).toLocaleString()}</span>
                      <span className={m.tipo === "ENTRADA" ? "text-green-700 font-semibold" : "text-rose-700 font-semibold"}>{m.tipo}</span>
                      <span>{m.cantidad}</span>
                      <span>{m.usuario?.username ?? "-"}</span>
                      <span className="truncate" title={m.nota ?? ""}>{m.nota ?? ""}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    ) : null;

  const movementModal =
    showMovementModal && selectedPart ? (
      <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-3 py-6">
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowMovementModal(false)} />
        <div className="relative w-full max-w-md bg-white border border-slate-200 shadow-2xl rounded-xl md:rounded-2xl p-4 md:p-6 flex flex-col gap-4 max-h-[85vh] overflow-y-auto dark:bg-slate-900 dark:border-slate-800">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Registrar movimiento</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">Pieza {selectedPart.codigo_referencia ?? "-"}</p>
            </div>
            <button
              onClick={() => setShowMovementModal(false)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              Cerrar
            </button>
          </div>

          <form className="space-y-3" onSubmit={handleSubmitMovement}>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-slate-600 dark:text-slate-400">Tipo</label>
              <select
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
                value={movementTipo}
                onChange={(e) => setMovementTipo(e.target.value as "ENTRADA" | "SALIDA")}
                disabled={movementSubmitBusy}
              >
                <option value="ENTRADA">Entrada</option>
                <option value="SALIDA">Salida</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-slate-600 dark:text-slate-400">Cantidad</label>
              <input
                type="number"
                min={1}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
                value={movementCantidad}
                onChange={(e) => setMovementCantidad(e.target.value)}
                disabled={movementSubmitBusy}
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-slate-600 dark:text-slate-400">Nota (opcional)</label>
              <textarea
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
                rows={2}
                value={movementNota}
                onChange={(e) => setMovementNota(e.target.value)}
                disabled={movementSubmitBusy}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMovementModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={movementSubmitBusy}
                className="rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-semibold shadow-sm hover:bg-blue-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus:ring-blue-900/50"
              >
                {movementSubmitBusy ? "Registrando..." : "Guardar"}
              </button>
            </div>
          </form>
        </div>
      </div>
    ) : null;

  if (token && user) {
    return (
      <div className="min-h-screen px-4 pb-12 bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
        <header className="max-w-5xl mx-auto pt-12 pb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold text-blue-400 uppercase tracking-wide">Panel administrador</p>
            <h1 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-slate-50">Bienvenido, {user.username}</h1>
            <p className="text-slate-600 dark:text-slate-300 text-sm">Rol: {user.rol}</p>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              onClick={handleLogout}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cerrar sesión
            </button>
          </div>
        </header>

        <nav className="max-w-5xl mx-auto mb-6 flex flex-wrap items-center gap-2 text-sm">
          <button
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 font-semibold text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
            onClick={() => {
              setShowAvailableModal(true);
              loadAvailableParts();
            }}
          >
            Disponibles y stock
          </button>
          <div className="relative" ref={inventoryMenuRef}>
            <button
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 font-semibold text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
              onClick={() => setInventoryMenuOpen((open) => !open)}
              aria-expanded={inventoryMenuOpen}
            >
              Inventario
              <span className="text-xs">▾</span>
            </button>
            {inventoryMenuOpen && (
              <div className="absolute left-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900 z-20">
                <button
                  className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:text-slate-100 dark:hover:bg-slate-800"
                  onClick={() => {
                    setShowNewPartModal(true);
                    setInventoryMenuOpen(false);
                  }}
                  disabled={!isAdmin || partsBusy}
                >
                  Nuevo registro
                </button>
                <button
                  className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800"
                  onClick={() => {
                    setShowManagePartsModal(true);
                    loadParts();
                    setInventoryMenuOpen(false);
                  }}
                >
                  Gestión
                </button>
                {!isAdmin && <p className="px-3 py-2 text-xs text-amber-600">Solo administradores pueden crear o editar.</p>}
              </div>
            )}
          </div>
          <button
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 font-semibold text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
            onClick={() => {
              setShowUsersPanel(true);
              loadUsers();
            }}
            disabled={!isAdmin}
          >
            Usuarios
          </button>
          <button
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 font-semibold text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
            onClick={() => scrollToSection("section-reportes")}
          >
            Reportes
          </button>
        </nav>

        <main className="max-w-5xl mx-auto grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2 bg-white border border-slate-200 shadow-sm rounded-2xl p-6 flex flex-col gap-4 dark:bg-slate-800 dark:border-slate-700">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Búsqueda rápida</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">Encuentra piezas por código, nombre, VIN, ubicación o cualquier texto.</p>
            <form className="space-y-4" onSubmit={handleSearch}>
              <div className="relative">
                <input
                  type="text"
                  className="w-full rounded-xl border border-slate-200 px-4 py-2.5 pl-10 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"
                  placeholder="Ej. QR0001, filtro, 2020, VIN"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  disabled={partsBusy}
                />
                <span className="absolute left-3 top-2.5 text-slate-400" aria-hidden>
                  🔍
                </span>
                {search.trim().length >= 2 && (liveBusy || liveResults.length > 0 || liveError) && (
                  <div className="absolute left-0 right-0 mt-2 rounded-xl border border-slate-200 bg-white shadow-lg z-10 max-h-64 overflow-auto dark:bg-slate-900 dark:border-slate-700">
                    <div className="px-3 py-2 text-xs text-slate-500 flex items-center gap-2 dark:text-slate-300">
                      {liveBusy ? "Buscando..." : "Coincidencias"}
                      {liveError && <span className="text-rose-500">{liveError}</span>}
                    </div>
                    {liveResults.map((p) => (
                      <button
                        key={`${p.id}-${p.codigo_referencia}`}
                        type="button"
                        onClick={() => {
                          setSelectedPart(p);
                          setShowPartDetailModal(true);
                          setFeedback("Pieza encontrada");
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 text-sm text-slate-700 border-t border-slate-100 dark:text-slate-200 dark:border-slate-800 dark:hover:bg-slate-800"
                      >
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{p.codigo_referencia ?? "(sin código)"}</div>
                        <div className="text-xs text-slate-500 flex gap-2 flex-wrap dark:text-slate-300">
                          <span>{p.tipo_pieza ?? ""}</span>
                          <span>{p.vehiculo?.marca ?? ""}</span>
                          <span>{p.vehiculo?.modelo ?? ""}</span>
                          <span>{p.vehiculo?.anio ?? ""}</span>
                          <span>{p.motor ?? ""}</span>
                        </div>
                      </button>
                    ))}
                    {!liveBusy && liveResults.length === 0 && !liveError && (
                      <div className="px-3 py-2 text-xs text-slate-500 border-t border-slate-100 dark:text-slate-300 dark:border-slate-800">Sin resultados</div>
                    )}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                  disabled={partsBusy}
                >
                  {partsBusy ? "Buscando..." : "Buscar"}
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                  onClick={() => {
                    setSearch("");
                    setFeedback(null);
                  }}
                  disabled={partsBusy}
                >
                  Limpiar
                </button>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">Abre automáticamente la gestión con los resultados.</p>
            </form>
          </div>

          <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-6 flex flex-col gap-4 dark:bg-slate-900 dark:border-slate-800">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Lector QR</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">Escanea un QR o pega el código para abrir la pieza al instante.</p>
            <input
              type="text"
              placeholder="Resultado del QR"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
              value={qrValue}
              onChange={(e) => setQrValue(e.target.value)}
              disabled={partsBusy}
            />
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2 text-sm text-slate-700 cursor-pointer hover:border-blue-400 dark:border-slate-700 dark:text-slate-200 dark:hover:border-blue-400/80">
                📷 Abrir cámara / foto
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleQrFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <button
                type="button"
                onClick={() => handleQrSearch()}
                disabled={partsBusy || !qrValue}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus:ring-blue-900/50"
              >
                {partsBusy ? "Buscando..." : "Buscar por QR"}
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">La consulta QR es pública; no requiere sesión.</p>
          </div>

          <div id="section-disponibles" className="md:col-span-3 h-px" aria-hidden></div>

          <div id="section-inventario" className="md:col-span-3 h-px" aria-hidden></div>

          <div className="md:col-span-3 grid gap-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">Ejemplo</p>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Tarjeta de producto (Motor)</h2>
              </div>
            </div>
            <ProductCard
              title="Motor 3.5L Turbo"
              subtitle="FORD F-150 2018"
              description="Motor con 80k millas, listo para instalar."
              stats="80k millas"
            />
          </div>

          <div id="section-reportes" className="md:col-span-3 bg-white border border-dashed border-slate-300 shadow-sm rounded-2xl p-6 flex flex-col gap-3 dark:bg-slate-800 dark:border-slate-700">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Reportes</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">Exportes y reportes estarán aquí. Por ahora es un marcador de posición.</p>
              </div>
              <button
                type="button"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                disabled
              >
                Próximamente
              </button>
            </div>
          </div>
        </main>
          {showNewPartModal && (
            <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-3 py-6">
              <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowNewPartModal(false)} />
              <div className="relative w-full max-w-3xl bg-white border border-slate-200 shadow-2xl rounded-xl md:rounded-2xl p-4 md:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Nuevo registro de pieza</h2>
                    <p className="text-sm text-slate-600">Completa los campos para crear una pieza.</p>
                  </div>
                  <button
                    onClick={() => setShowNewPartModal(false)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cerrar
                  </button>
                </div>

                <form onSubmit={handleCreatePart} className="grid gap-4 md:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Tipo de pieza *</label>
                    <select
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={partTipo}
                      onChange={(e) => {
                        const value = e.target.value;
                        setPartTipo(value);
                        if (value === "transmision") {
                          setPartTransmision("MT");
                          setPartTransmisionId("");
                        }
                        if (value !== "motor") {
                          setPartMotor("");
                        }
                      }}
                      disabled={partsBusy || !isAdmin}
                      required
                    >
                      <option value="">Selecciona tipo</option>
                      <option value="motor">Motor</option>
                      <option value="transmision">Transmisión</option>
                      <option value="diferencial">Diferencial</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">VIN</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                        value={partVin}
                        onChange={(e) => setPartVin(e.target.value)}
                        disabled={partsBusy || !isAdmin}
                      />
                      <button
                        type="button"
                        onClick={handleDecodeVin}
                        disabled={vinBusy || !partVin}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {vinBusy ? "Buscando" : "Autocompletar"}
                      </button>
                    </div>
                  </div>
                  {partTipo === "motor" && (
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-slate-600">Motor (litraje)</label>
                      <input
                        type="text"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                        placeholder="Ej: 2.0L"
                        value={partMotor}
                        onChange={(e) => setPartMotor(e.target.value)}
                        disabled={partsBusy || !isAdmin}
                      />
                    </div>
                  )}
                  {partTipo === "transmision" && (
                    <>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-slate-600">Transmisión</label>
                        <select
                          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                          value={partTransmision}
                          onChange={(e) => setPartTransmision(e.target.value)}
                          disabled={partsBusy || !isAdmin}
                        >
                          <option value="MT">MT</option>
                          <option value="AT">AT</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-slate-600">ID de transmisión</label>
                        <input
                          type="text"
                          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                          placeholder="Ej: 6L50-1234"
                          value={partTransmisionId}
                          onChange={(e) => setPartTransmisionId(e.target.value)}
                          disabled={partsBusy || !isAdmin}
                        />
                      </div>
                    </>
                  )}
                  <div className="flex flex-col gap-1 md:col-span-2">
                    <label className="text-xs text-slate-600">Descripción</label>
                    <textarea
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      rows={2}
                      value={partDescripcion}
                      onChange={(e) => setPartDescripcion(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Marca</label>
                    <input
                      type="text"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={partMarca}
                      onChange={(e) => setPartMarca(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Modelo</label>
                    <input
                      type="text"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={partModelo}
                      onChange={(e) => setPartModelo(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Año</label>
                    <input
                      type="number"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={partAnio}
                      onChange={(e) => setPartAnio(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>
                  
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Millas</label>
                    <select
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={partMillas}
                      onChange={(e) => setPartMillas(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    >
                      <option value="1000-50000">1000 - 50000</option>
                      <option value="51000-100000">51000 - 100000</option>
                      <option value="101000-150000">101000 - 150000</option>
                      <option value="150000+">150000 +</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Bloque</label>
                    <select
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={partBloque}
                      onChange={(e) => setPartBloque(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    >
                      <option value="">Selecciona bloque</option>
                      <option value="Bloque A">Bloque A</option>
                      <option value="Bloque B">Bloque B</option>
                      <option value="Bloque C">Bloque C</option>
                      <option value="Bloque D">Bloque D</option>
                      <option value="Bloque E">Bloque E</option>
                      <option value="Bloque F">Bloque F</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Estante</label>
                    <input
                      type="text"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={partEstante}
                      onChange={(e) => setPartEstante(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>

                  <div className="md:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewPartModal(false)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={partsBusy || !isAdmin}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                    >
                      {partsBusy ? "Guardando..." : "Guardar"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {showAvailableModal && (
            <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-3 py-6">
              <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowAvailableModal(false)} />
              <div className="relative w-full max-w-5xl bg-white border border-slate-200 shadow-2xl rounded-xl md:rounded-2xl p-4 md:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto dark:bg-slate-800 dark:border-slate-700">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Disponibles y stock</h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300">Vista rápida de ítems, incluye agotados (stock 0 en rojo).</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={loadAvailableParts}
                      disabled={availableBusy || !token}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      {availableBusy ? "Cargando..." : "Actualizar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAvailableModal(false)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
                {availableError && <p className="text-sm text-rose-600">{availableError}</p>}
                <div className="rounded-lg border border-slate-200 overflow-hidden max-h-[60vh] overflow-y-auto dark:border-slate-700">
                  <div className="grid grid-cols-5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-2 dark:bg-slate-700 dark:text-slate-200">
                    <span>Código</span>
                    <span>Tipo</span>
                    <span>Vehículo</span>
                    <span>Ubicación</span>
                    <span className="text-right pr-2">Stock</span>
                  </div>
                  {availableBusy ? (
                    <div className="px-3 py-3 text-sm text-slate-600 dark:text-slate-300">Cargando existencias...</div>
                  ) : availableParts.length === 0 ? (
                    <div className="px-3 py-3 text-sm text-slate-600 dark:text-slate-300">Sin piezas cargadas</div>
                  ) : (
                    availableParts.map((p) => (
                      <div
                        key={p.id}
                        className="grid grid-cols-5 text-xs text-slate-700 dark:text-slate-200 px-3 py-2 border-top border-slate-100 dark:border-slate-700"
                      >
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{p.codigo_referencia ?? "-"}</span>
                        <span>{p.tipo_pieza ?? "-"}</span>
                        <span>{`${p.vehiculo?.marca ?? ""} ${p.vehiculo?.modelo ?? ""} ${p.vehiculo?.anio ?? ""}`.trim() || "-"}</span>
                        <span>{`${p.ubicacion_rel?.bloque ?? "-"}/${p.ubicacion_rel?.estante ?? "-"}`}</span>
                        <span
                          className={`text-right pr-2 font-semibold ${p.stock === 0 ? "text-rose-600" : p.stock <= 2 ? "text-amber-600" : "text-emerald-700"}`}
                        >
                          {p.stock ?? 0}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Puedes registrar salidas hasta llegar a 0; no se permite negativo.</p>
              </div>
            </div>
          )}

          {showManagePartsModal && (
            <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-3 py-6">
              <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowManagePartsModal(false)} />
              <div className="relative w-full max-w-5xl bg-white border border-slate-200 shadow-2xl rounded-xl md:rounded-2xl p-4 md:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Gestión de piezas</h2>
                    <p className="text-sm text-slate-600">Lista de piezas disponibles.</p>
                  </div>
                  <button
                    onClick={() => setShowManagePartsModal(false)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cerrar
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 text-sm text-slate-700 space-y-3 max-h-[70vh] overflow-auto">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900">Piezas registradas</p>
                    {partsBusy && <span className="text-xs text-blue-600">Cargando...</span>}
                    <button
                      type="button"
                      onClick={loadParts}
                      disabled={!token || partsBusy}
                      className="ml-auto rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {token ? "Refrescar" : "Ingresa para refrescar"}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {parts.map((p) => {
                      const isMotor = p.tipo_pieza === "motor";
                      const isTransmision = p.tipo_pieza === "transmision";
                      return (
                        <div key={p.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="font-semibold text-slate-900 text-sm">{(p.tipo_pieza ?? "Pieza").toUpperCase()}</p>
                            <p className="text-xs text-slate-500 flex gap-2 flex-wrap">
                              <span>Código: {p.codigo_referencia ?? "-"}</span>
                              <span>Tipo: {p.tipo_pieza ?? "-"}</span>
                              <span>Millas: {p.estado ?? "-"}</span>
                            </p>
                            {isMotor && (
                              <p className="text-xs text-slate-500 flex gap-2 flex-wrap">
                                <span>Motor: {p.motor ?? "-"}</span>
                              </p>
                            )}
                            {isTransmision && (
                              <p className="text-xs text-slate-500 flex gap-2 flex-wrap">
                                <span>Transmisión: {p.transmision ?? "-"}</span>
                                <span>ID trans.: {p.transmision_id ?? "-"}</span>
                              </p>
                            )}
                            {!isMotor && !isTransmision && (
                              <p className="text-xs text-slate-500 flex gap-2 flex-wrap">
                                <span>Motor: {p.motor ?? "-"}</span>
                                <span>Transmisión: {p.transmision ?? "-"}</span>
                              </p>
                            )}
                            {p.descripcion && <p className="text-xs text-slate-500">{p.descripcion}</p>}
                            <p className="text-xs text-slate-500 flex gap-2 flex-wrap">
                              <span>VIN: {p.vehiculo?.vin ?? "-"}</span>
                              <span>Marca: {p.vehiculo?.marca ?? "-"}</span>
                              <span>Modelo: {p.vehiculo?.modelo ?? "-"}</span>
                              <span>Año: {p.vehiculo?.anio ?? "-"}</span>
                            </p>
                            <p className="text-xs text-slate-500 flex gap-2 flex-wrap">
                              <span>Bloque: {p.ubicacion_rel?.bloque ?? "-"}</span>
                              <span>Estante: {p.ubicacion_rel?.estante ?? "-"}</span>
                            </p>
                          </div>
                          <div className="flex flex-col gap-1 items-end">
                            <button
                              onClick={() => handleOpenDetail(p)}
                              className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Ver detalle
                            </button>
                            {isAdmin && (
                              <div className="flex gap-1">
                                <button
                                  onClick={() => handleOpenEdit(p)}
                                  disabled={partsBusy}
                                  className="rounded-lg border border-blue-200 text-blue-600 px-2 py-1 text-xs font-semibold hover:bg-blue-50 disabled:opacity-50"
                                >
                                  Editar
                                </button>
                                <button
                                  onClick={() => handleDeletePart(p.id)}
                                  disabled={partsBusy}
                                  className="rounded-lg border border-rose-200 text-rose-600 px-2 py-1 text-xs font-semibold hover:bg-rose-50 disabled:opacity-50"
                                >
                                  Eliminar
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {parts.length === 0 && <p className="text-xs text-slate-500">No hay piezas cargadas.</p>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {detailModal}
          {movementModal}

          {showEditPartModal && selectedPart && (
            <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-3 py-6">
              <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowEditPartModal(false)} />
              <div className="relative w-full max-w-3xl bg-white border border-slate-200 shadow-2xl rounded-xl md:rounded-2xl p-4 md:p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Editar pieza</h2>
                    <p className="text-sm text-slate-600">Código: {selectedPart.codigo_referencia ?? "-"}</p>
                  </div>
                  <button
                    onClick={() => setShowEditPartModal(false)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cerrar
                  </button>
                </div>

                <form onSubmit={handleUpdatePart} className="grid gap-4 md:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Tipo de pieza *</label>
                    <select
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={editTipo}
                      onChange={(e) => {
                        const value = e.target.value;
                        setEditTipo(value);
                        if (value === "transmision") {
                          setEditTransmision("MT");
                          setEditTransmisionId("");
                        }
                      }}
                      disabled={partsBusy || !isAdmin}
                      required
                    >
                      <option value="">Selecciona tipo</option>
                      <option value="motor">Motor</option>
                      <option value="transmision">Transmisión</option>
                      <option value="diferencial">Diferencial</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">VIN</label>
                    <input
                      type="text"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={editVin}
                      onChange={(e) => setEditVin(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>

                  {editTipo === "motor" && (
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-slate-600">Motor</label>
                      <input
                        type="text"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                        value={editMotor}
                        onChange={(e) => setEditMotor(e.target.value)}
                        disabled={partsBusy || !isAdmin}
                      />
                    </div>
                  )}

                  {editTipo === "transmision" && (
                    <>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-slate-600">Transmisión</label>
                        <select
                          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                          value={editTransmision}
                          onChange={(e) => setEditTransmision(e.target.value)}
                          disabled={partsBusy || !isAdmin}
                        >
                          <option value="MT">MT</option>
                          <option value="AT">AT</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs text-slate-600">ID de transmisión</label>
                        <input
                          type="text"
                          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                          placeholder="Ej: 6L50-1234"
                          value={editTransmisionId}
                          onChange={(e) => setEditTransmisionId(e.target.value)}
                          disabled={partsBusy || !isAdmin}
                        />
                      </div>
                    </>
                  )}

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Descripción</label>
                    <textarea
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      rows={2}
                      value={editDescripcion}
                      onChange={(e) => setEditDescripcion(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Marca</label>
                    <input
                      type="text"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={editMarca}
                      onChange={(e) => setEditMarca(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Modelo</label>
                    <input
                      type="text"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={editModelo}
                      onChange={(e) => setEditModelo(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Año</label>
                    <input
                      type="number"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={editAnio}
                      onChange={(e) => setEditAnio(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Millas</label>
                    <select
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={editMillas}
                      onChange={(e) => setEditMillas(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    >
                      <option value="1000-50000">1000 - 50000</option>
                      <option value="51000-100000">51000 - 100000</option>
                      <option value="101000-150000">101000 - 150000</option>
                      <option value="150000+">150000 +</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Bloque</label>
                    <select
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={editBloque}
                      onChange={(e) => setEditBloque(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    >
                      <option value="">Selecciona bloque</option>
                      <option value="Bloque A">Bloque A</option>
                      <option value="Bloque B">Bloque B</option>
                      <option value="Bloque C">Bloque C</option>
                      <option value="Bloque D">Bloque D</option>
                      <option value="Bloque E">Bloque E</option>
                      <option value="Bloque F">Bloque F</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs text-slate-600">Estante</label>
                    <input
                      type="text"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                      value={editEstante}
                      onChange={(e) => setEditEstante(e.target.value)}
                      disabled={partsBusy || !isAdmin}
                    />
                  </div>

                  <div className="md:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEditPartModal(false)}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={partsBusy || !isAdmin}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                    >
                      {partsBusy ? "Guardando..." : "Guardar cambios"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {showUsersPanel && (
            <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
              <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowUsersPanel(false)} />
              <div className="relative w-full max-w-4xl bg-white border border-slate-200 shadow-2xl rounded-2xl p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Gestión de usuarios</h2>
                    <p className="text-sm text-slate-600">Administra cuentas y roles.</p>
                  </div>
                  <button
                    onClick={() => setShowUsersPanel(false)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cerrar
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <form onSubmit={handleCreateUser} className="rounded-xl border border-slate-200 p-4 bg-slate-50 text-sm text-slate-700 space-y-3">
                    <p className="font-semibold text-slate-900">Crear usuario</p>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-slate-600">Usuario</label>
                      <input
                        type="text"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        disabled={usersBusy}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-slate-600">Contraseña</label>
                      <input
                        type="password"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        disabled={usersBusy}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-slate-600">Rol</label>
                      <select
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                        value={newRole}
                        onChange={(e) => setNewRole(e.target.value)}
                        disabled={usersBusy}
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={usersBusy}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-white font-semibold shadow-sm hover:bg-blue-700 disabled:opacity-60"
                    >
                      {usersBusy ? "Guardando..." : "Crear"}
                    </button>
                  </form>

                  <div className="rounded-xl border border-slate-200 p-4 text-sm text-slate-700 space-y-3">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-900">Usuarios registrados</p>
                      {usersBusy && <span className="text-xs text-blue-600">Cargando...</span>}
                    </div>
                    <div className="max-h-64 overflow-auto space-y-2">
                      {users.map((u) => (
                        <div key={u.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="font-semibold text-slate-900 text-sm">{u.username}</p>
                            <p className="text-xs text-slate-500">Rol: {u.rol}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              className="rounded-lg border border-slate-200 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                              value={u.rol}
                              onChange={(e) => handleUpdateRole(u.id, e.target.value)}
                              disabled={usersBusy}
                            >
                              <option value="user">user</option>
                              <option value="admin">admin</option>
                            </select>
                            <button
                              onClick={() => handleDeleteUser(u.id)}
                              disabled={usersBusy}
                              className="rounded-lg border border-rose-200 text-rose-600 px-2 py-1 text-xs font-semibold hover:bg-rose-50 disabled:opacity-50"
                            >
                              Eliminar
                            </button>
                          </div>
                        </div>
                      ))}
                      {users.length === 0 && <p className="text-xs text-slate-500">No hay usuarios cargados.</p>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {feedback && (
            <div className="md:col-span-3 rounded-xl border border-blue-100 bg-blue-50 text-blue-800 px-4 py-3 text-sm shadow-sm dark:border-blue-900/50 dark:bg-blue-900/30 dark:text-blue-100">
              {feedback}
            </div>
          )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 pb-12">
      <header className="max-w-4xl mx-auto pt-12 pb-8 text-center flex flex-col gap-3">
        <div>
          <p className="text-sm font-semibold text-blue-600 uppercase tracking-wide">Inventario</p>
          <h1 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-slate-100 mt-2">Inventario Rodriguez Salvage Yard</h1>
          <p className="text-slate-600 dark:text-slate-300 mt-2 max-w-2xl mx-auto">
            Encuentra piezas por búsqueda o QR y accede con tu cuenta.
          </p>
        </div>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setShowLoginModal(true)}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus:ring-blue-900/50"
          >
            Iniciar sesión
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto grid gap-6 md:grid-cols-2">
        <section className="bg-white border border-slate-200 shadow-sm rounded-2xl p-6 flex flex-col gap-4 dark:bg-slate-900 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Búsqueda</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">Ingresa texto para localizar una pieza.</p>
          </div>
          <form onSubmit={handleSearch} className="flex gap-3">
            <div className="relative flex-1">
              <input
                type="search"
                placeholder="Buscar por nombre o código"
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 pl-10 text-sm bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <span className="absolute left-3 top-2.5 text-slate-400 dark:text-slate-500" aria-hidden>
                🔍
              </span>
              {search.trim().length >= 2 && (liveBusy || liveResults.length > 0 || liveError) && (
                <div className="absolute left-0 right-0 mt-2 rounded-xl border border-slate-200 bg-white shadow-lg z-10 max-h-64 overflow-auto dark:border-slate-700 dark:bg-slate-900">
                  <div className="px-3 py-2 text-xs text-slate-500 flex items-center gap-2 dark:text-slate-400">
                    {liveBusy ? "Buscando..." : "Coincidencias"}
                    {liveError && <span className="text-rose-500">{liveError}</span>}
                  </div>
                  {liveResults.map((p) => (
                    <button
                      key={`${p.id}-${p.codigo_referencia}`}
                      type="button"
                      onClick={() => {
                        setSelectedPart(p);
                        setShowPartDetailModal(true);
                        setFeedback("Pieza encontrada");
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-blue-50 text-sm text-slate-700 border-t border-slate-100 dark:text-slate-100 dark:border-slate-800 dark:hover:bg-slate-800"
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{p.codigo_referencia ?? "(sin código)"}</div>
                      <div className="text-xs text-slate-500 flex gap-2 flex-wrap dark:text-slate-300">
                        <span>{p.tipo_pieza ?? ""}</span>
                        <span>{p.vehiculo?.marca ?? ""}</span>
                        <span>{p.vehiculo?.modelo ?? ""}</span>
                        <span>{p.vehiculo?.anio ?? ""}</span>
                        <span>{p.motor ?? ""}</span>
                      </div>
                    </button>
                  ))}
                  {!liveBusy && liveResults.length === 0 && !liveError && (
                    <div className="px-3 py-2 text-xs text-slate-500 border-t border-slate-100 dark:text-slate-400 dark:border-slate-800">Sin resultados</div>
                  )}
                </div>
              )}
            </div>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus:ring-blue-900/50"
            >
              Buscar
            </button>
          </form>
        </section>

        <section className="bg-white border border-slate-200 shadow-sm rounded-2xl p-6 flex flex-col gap-4 dark:bg-slate-900 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Lector QR</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">Usa la cámara o pega el valor leído.</p>
          </div>
          <div className="flex flex-col gap-3">
            <input
              type="text"
              placeholder="Resultado del QR"
              className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
              value={qrValue}
              onChange={(e) => setQrValue(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2 text-sm text-slate-700 cursor-pointer hover:border-blue-400 dark:border-slate-700 dark:text-slate-200 dark:hover:border-blue-400/80">
                📷 Abrir cámara / foto
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleQrFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <button
                type="button"
                onClick={handleQrPaste}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus:ring-blue-900/50"
              >
                Confirmar QR
              </button>
            </div>
          </div>
        </section>

        {detailModal}
        {movementModal}
        {showLoginModal && (
          <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-3 py-6">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowLoginModal(false)} />
            <div className="relative w-full max-w-md bg-white border border-slate-200 shadow-2xl rounded-xl md:rounded-2xl p-4 md:p-6 flex flex-col gap-4 max-h-[85vh] overflow-y-auto dark:bg-slate-900 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Iniciar sesión</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Ingresa tus credenciales para acceder al panel.</p>
                </div>
                <button
                  onClick={() => setShowLoginModal(false)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  Cerrar
                </button>
              </div>

              <form onSubmit={handleLogin} className="space-y-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-slate-600 dark:text-slate-400">Usuario</label>
                  <input
                    type="text"
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
                    placeholder="admin"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={busy}
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-slate-600 dark:text-slate-400">Contraseña</label>
                  <input
                    type="password"
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900/40"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    required
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowLoginModal(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-blue-600 text-white px-4 py-2 text-sm font-semibold shadow-sm hover:bg-blue-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus:ring-blue-900/50"
                  >
                    {busy ? "Ingresando..." : "Entrar"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {feedback && (
          <div className="md:col-span-2 rounded-xl border border-blue-100 bg-blue-50 text-blue-800 px-4 py-3 text-sm shadow-sm dark:border-blue-900/50 dark:bg-blue-900/30 dark:text-blue-100">
            {feedback}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
