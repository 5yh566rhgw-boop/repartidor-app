"use client";

import { useState } from "react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

import L from "leaflet";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

// FIX ICONOS LEAFLET (NEXT.JS)
delete (L.Icon.Default.prototype as any)._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

type Punto = {
  lat: number;
  lon: number;
};

export default function Home() {
  const [puntos, setPuntos] = useState<Punto[]>([]);
  const [direccion, setDireccion] = useState("");
  const [rutaReal, setRutaReal] = useState<[number, number][]>([]);

  // DISTANCIA (Haversine)
  const distancia = (a: Punto, b: Punto) => {
    const R = 6371;

    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLon = ((b.lon - a.lon) * Math.PI) / 180;

    const lat1 = (a.lat * Math.PI) / 180;
    const lat2 = (b.lat * Math.PI) / 180;

    const x =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.sin(dLon / 2) *
        Math.sin(dLon / 2) *
        Math.cos(lat1) *
        Math.cos(lat2);

    const c = 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));

    return R * c;
  };

  // OPTIMIZACIÓN GREEDY
  const optimizarRuta = (lista: Punto[]) => {
    if (lista.length <= 2) return lista;

    const sinVisitar = [...lista];
    const ordenado: Punto[] = [];

    let actual = sinVisitar.shift()!;
    ordenado.push(actual);

    while (sinVisitar.length > 0) {
      let mejorIndex = 0;
      let menorDistancia = Infinity;

      sinVisitar.forEach((p, i) => {
        const d = distancia(actual, p);
        if (d < menorDistancia) {
          menorDistancia = d;
          mejorIndex = i;
        }
      });

      actual = sinVisitar[mejorIndex];
      ordenado.push(actual);
      sinVisitar.splice(mejorIndex, 1);
    }

    return ordenado;
  };

  // RUTA REAL ENTRE 2 PUNTOS (OSRM)
  const obtenerRuta = async (origen: Punto, destino: Punto) => {
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${origen.lon},${origen.lat};${destino.lon},${destino.lat}?overview=full&geometries=geojson`
    );

    const data = await res.json();

    if (!data.routes || data.routes.length === 0) return [];

    return data.routes[0].geometry.coordinates.map(
      (c: [number, number]) => [c[1], c[0]] as [number, number]
    );
  };

  // GENERAR RUTA COMPLETA
  const generarRutaCompleta = async (lista: Punto[]) => {
    if (lista.length < 2) {
      setRutaReal([]);
      return;
    }

    let rutaFinal: [number, number][] = [];

    for (let i = 0; i < lista.length - 1; i++) {
      const tramo = await obtenerRuta(lista[i], lista[i + 1]);
      rutaFinal = [...rutaFinal, ...tramo];
    }

    setRutaReal(rutaFinal);
  };

  // BUSCAR DIRECCIÓN
  const buscarDireccion = async () => {
    if (!direccion) return;

    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        direccion
      )}`
    );

    const data = await res.json();

    if (!data || data.length === 0) {
      alert("No se encontró la dirección");
      return;
    }

    const lugar = data[0];

    const nuevo: Punto = {
      lat: parseFloat(lugar.lat),
      lon: parseFloat(lugar.lon),
    };

    const nuevosPuntos = [...puntos, nuevo];

    // 🔥 OPTIMIZAR RUTA
    const optimizados = optimizarRuta(nuevosPuntos);

    setPuntos(optimizados);

    await generarRutaCompleta(optimizados);

    setDireccion("");
  };

  // ELIMINAR PUNTO
  const eliminarPunto = async (index: number) => {
    const nuevos = puntos.filter((_, i) => i !== index);

    setPuntos(nuevos);
    await generarRutaCompleta(nuevos);
  };

  return (
    <main className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-6xl mx-auto bg-white p-6 rounded-2xl shadow-xl">
        <h1 className="text-3xl font-bold mb-6">
          Repartidor App 🚚 (Nivel Pro)
        </h1>

        {/* INPUT */}
        <div className="flex gap-2 mb-4">
          <input
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            placeholder="Escribe una dirección..."
            className="flex-1 p-2 border rounded-lg"
          />

          <button
            onClick={buscarDireccion}
            className="bg-blue-600 text-white px-4 rounded-lg"
          >
            Agregar
          </button>
        </div>

        <p className="mb-4 text-sm text-gray-600">
          Direcciones → optimización automática → ruta real 🧠
        </p>

        {/* MAPA */}
        <div className="h-[600px] rounded-2xl overflow-hidden">
          <MapContainer
            center={[19.4326, -99.1332]}
            zoom={12}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* RUTA REAL */}
            {rutaReal.length > 1 && (
              <Polyline
                positions={rutaReal}
                pathOptions={{
                  color: "blue",
                  weight: 5,
                }}
              />
            )}

            {/* MARCADORES */}
            {puntos.map((punto, index) => (
              <Marker
                key={index}
                position={[punto.lat, punto.lon]}
                eventHandlers={{
                  click: () => eliminarPunto(index),
                }}
              >
                <Popup>
                  📍 Parada {index + 1}
                  <br />
                  <button
                    onClick={() => eliminarPunto(index)}
                    style={{ color: "red" }}
                  >
                    Eliminar
                  </button>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>
    </main>
  );
}