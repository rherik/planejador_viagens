import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, ExternalLink, Navigation } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

export function RouteNavigationMenu({ links }: {
  links: { googleMaps: string; waze: string; omittedWaypoints: number };
}) {
  const reducedMotion = useReducedMotion();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <motion.button type="button" whileTap={reducedMotion ? undefined : { scale: 0.97 }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-bg/95 px-3 text-xs font-medium text-fg shadow-sm hover:border-primary">
          <Navigation className="size-3.5" aria-hidden />Abrir rota<ChevronDown className="size-3.5" aria-hidden />
        </motion.button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={8} align="end" collisionPadding={12} asChild>
          <motion.div initial={{ opacity: 1, y: reducedMotion ? 0 : -4 }} animate={{ y: 0 }} transition={{ duration: 0.15 }}
            className="z-[60] w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-line bg-surface p-2 text-fg shadow-xl">
            <DropdownMenu.Item asChild>
              <a href={links.googleMaps} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-surface-2">Google Maps<ExternalLink className="size-3.5" aria-hidden /></a>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <a href={links.waze} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-surface-2">Waze<ExternalLink className="size-3.5" aria-hidden /></a>
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-2 h-px bg-line" />
            <p className="px-3 pb-2 text-xs leading-relaxed text-muted">Google Maps: até 3 paradas para compatibilidade móvel.{links.omittedWaypoints > 0 ? ` ${links.omittedWaypoints} parada(s) não enviada(s).` : ""} Waze: destino a partir da sua localização atual. Os aplicativos recalculam o caminho; a geometria pode ser diferente.</p>
          </motion.div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
