import {
  ArrowCounterClockwiseIcon, ArrowRightIcon, CalendarBlankIcon, CaretLeftIcon, CaretRightIcon, CheckCircleIcon,
  CoffeeIcon, DownloadSimpleIcon, FlameIcon, GearIcon, GlobeIcon, LightningIcon, PauseIcon, PencilSimpleIcon,
  PlantIcon, PlayIcon, StopIcon, SunIcon, TargetIcon, TicketIcon, TimerIcon, TrashIcon, UploadSimpleIcon,
} from '@phosphor-icons/react';

// One icon set (Phosphor) for the whole app; names stay the same as before.
const ICONS = {
  globe: GlobeIcon, sun: SunIcon, settings: GearIcon,
  clock: TimerIcon,
  flame: FlameIcon,
  calendar: CalendarBlankIcon,
  target: TargetIcon,
  seedling: PlantIcon,
  trash: TrashIcon,
  edit: PencilSimpleIcon,
  download: DownloadSimpleIcon,
  upload: UploadSimpleIcon,
  arrowRight: ArrowRightIcon,
  check: CheckCircleIcon,
  play: PlayIcon,
  pause: PauseIcon,
  ticket: TicketIcon,
  reset: ArrowCounterClockwiseIcon,
  stop: StopIcon,
  caretLeft: CaretLeftIcon,
  caretRight: CaretRightIcon,
  bolt: LightningIcon,
  coffee: CoffeeIcon,
};

export default function Icon({ name, size = 18, className = '', weight = 'regular' }) {
  const Glyph = ICONS[name];
  if (!Glyph) return null;
  return <Glyph className={`sf-icon ${className}`} size={size} weight={weight} aria-hidden="true" />;
}
