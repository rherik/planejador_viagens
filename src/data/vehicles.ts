import type { VehicleProfile } from "@/lib/route-costs";

export type VehiclePresetId = "himalayan-411" | "civic-simulation";

export const VEHICLE_PRESETS: Record<VehiclePresetId, VehicleProfile> = {
  "himalayan-411": {
    name: "Moto (simulação)",
    vehicleYear: 2022,
    vehicleClass: "motorcycle",
    fuelType: "gasoline",
    consumptionKmPerL: 26,
    tankLiters: 15,
    usableLiters: 11,
    fuelPricePerL: 6.4,
  },
  "civic-simulation": {
    name: "Honda Civic (simulação)",
    vehicleYear: 2022,
    vehicleClass: "car",
    fuelType: "gasoline",
    consumptionKmPerL: 10,
    tankLiters: 50,
    usableLiters: 45,
    fuelPricePerL: 6.4,
  },
};

export const CAR_PREP = [
  {
    id: "car-docs",
    title: "Documentos e assistência",
    text: "CNH, CRLV, seguro/assistência e contatos de emergência acessíveis antes de sair.",
  },
  {
    id: "car-tires",
    title: "Pneus, estepe e calibragem",
    text: "Confira pressão com o carro frio, sulcos, estepe e ferramentas para troca.",
  },
  {
    id: "car-safety",
    title: "Triângulo, macaco e chave de roda",
    text: "Confirme que estão no veículo e em condição de uso; leve água e carregador para o celular.",
  },
  {
    id: "car-breaks",
    title: "Pausas e luz do dia",
    text: "Planeje paradas para descanso e evite compensar atrasos dirigindo cansado ou à noite.",
  },
];

export function vehiclePresetIdFor(vehicle: VehicleProfile): VehiclePresetId {
  return vehicle.vehicleClass === "motorcycle" ? "himalayan-411" : "civic-simulation";
}
