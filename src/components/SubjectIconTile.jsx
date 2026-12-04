import {
  AtomIcon, BankIcon, BarbellIcon, BookOpenIcon, BrainIcon, BriefcaseIcon, CalculatorIcon, CameraIcon,
  ChartLineUpIcon, CodeIcon, CompassIcon, CpuIcon, DatabaseIcon, DnaIcon, FilmSlateIcon, FlaskIcon,
  FunctionIcon, GlobeHemisphereWestIcon, GraduationCapIcon, HeartbeatIcon, LeafIcon,
  LightbulbIcon, MathOperationsIcon, MicrophoneIcon, MusicNotesIcon, NotebookIcon, PaletteIcon, PenNibIcon,
  PlanetIcon, RobotIcon, ScalesIcon, TerminalWindowIcon, TranslateIcon,
} from '@phosphor-icons/react';
import { useTheme } from '../context/ThemeContext';

const GLYPHS = {
  code: CodeIcon, terminal: TerminalWindowIcon, cpu: CpuIcon, robot: RobotIcon, database: DatabaseIcon,
  function: FunctionIcon, math: MathOperationsIcon, calculator: CalculatorIcon, chart: ChartLineUpIcon,
  atom: AtomIcon, flask: FlaskIcon, dna: DnaIcon, brain: BrainIcon, heartbeat: HeartbeatIcon, planet: PlanetIcon,
  leaf: LeafIcon, book: BookOpenIcon, notebook: NotebookIcon, pen: PenNibIcon, translate: TranslateIcon,
  globe: GlobeHemisphereWestIcon, scales: ScalesIcon, bank: BankIcon, briefcase: BriefcaseIcon,
  cap: GraduationCapIcon, palette: PaletteIcon, music: MusicNotesIcon, camera: CameraIcon, film: FilmSlateIcon,
  barbell: BarbellIcon, bulb: LightbulbIcon,
  mic: MicrophoneIcon, compass: CompassIcon,
};

// A subject's icon as a porcelain (graphite at night) tile, tinted with the subject's hue unless plain.
// icon: { kind: 'mark' | 'glyph' | 'letter', key } from resolveSubjectIcon.
export default function SubjectIconTile({ icon, color, size = 56, plain = false }) {
  const { theme } = useTheme();
  const Glyph = icon.kind === 'glyph' ? GLYPHS[icon.key] : null;
  return (
    <span className={`sf-subject-mark is-${icon.kind}${plain ? ' is-plain' : ''}`} style={{ '--mark-color': color, '--mark-size': `${size}px` }} aria-hidden="true">
      {icon.kind === 'mark' && (
        <img src={`/desk/mark-${icon.key}-${theme === 'dark' ? 'dark' : 'light'}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" />
      )}
      {Glyph && <Glyph size={Math.round(size * 0.5)} weight="duotone" />}
      {icon.kind === 'letter' && <span className="sf-subject-mark-letter">{icon.key}</span>}
    </span>
  );
}
