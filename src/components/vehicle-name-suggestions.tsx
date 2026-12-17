import { suggestVehicleNames, type VehicleClass } from "@/lib/vehicle-name-search";
export function VehicleNameSuggestions({ value, vehicleClass, onSelect }: { value: string; vehicleClass: VehicleClass; onSelect: (name: string) => void }) {
  const suggestions = suggestVehicleNames(value, vehicleClass);
  if (!suggestions.length) return null;
  return <div className="mt-2 rounded-xl border border-line bg-surface p-3" aria-label="Sugestões de veículo">
    <p className="text-xs text-muted">Você quis dizer? Selecione somente se for o seu modelo; confira versão e ano antes de pesquisar.</p>
    <div className="mt-2 flex flex-wrap gap-2">{suggestions.map(name => <button type="button" key={name} className="min-h-10 rounded-full border border-line px-3 text-xs hover:border-primary focus-visible:outline-primary" onClick={() => onSelect(name)}>{name}</button>)}</div>
  </div>;
}
