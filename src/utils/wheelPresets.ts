import { SoundSettings, WheelSettings, WheelTheme, WheelThemeId } from '../types/wheel';

export const WHEEL_THEMES: Record<WheelThemeId, WheelTheme> = {
  studio: {
    id: 'studio',
    name: 'Classic Studio',
    slices: [
      '#2563EB', // Cobalt
      '#DC2626', // Crimson
      '#D97706', // Amber
      '#059669', // Emerald
      '#7C3AED', // Violet
      '#0891B2', // Teal
      '#DB2777', // Rose
      '#4F46E5', // Indigo
    ],
    rimColor: '#1E293B',
    pegColor: '#F8FAFC',
    pointerColor: '#DC2626',
  },
  'slot-machine': {
    id: 'slot-machine',
    name: 'Slot Machine',
    slices: [
      '#C81E1E', // Cherry Crimson
      '#FEF3C7', // Reel Ivory
      '#18181B', // Casino Obsidian
      '#EAB308', // Jackpot Gold
      '#15803D', // Lucky Seven Emerald
      '#FEF3C7', // Reel Ivory
      '#991B1B', // Velvet Ruby
      '#F59E0B', // Burnished Brass
    ],
    rimColor: '#78350F',
    pegColor: '#FEF08A',
    pointerColor: '#DC2626',
  },
  botanical: {
    id: 'botanical',
    name: 'Botanical',
    slices: [
      '#15803D',
      '#0F766E',
      '#B45309',
      '#4D7C0F',
      '#1D4ED8',
      '#9A3412',
      '#047857',
      '#A16207',
    ],
    rimColor: '#1C2A24',
    pegColor: '#FEFCE8',
    pointerColor: '#B45309',
  },
  citrus: {
    id: 'citrus',
    name: 'Warm Citrus',
    slices: [
      '#EA580C',
      '#E11D48',
      '#CA8A04',
      '#0D9488',
      '#C2410C',
      '#BE123C',
      '#D97706',
      '#0284C7',
    ],
    rimColor: '#292524',
    pegColor: '#FFFBEB',
    pointerColor: '#E11D48',
  },
  coastal: {
    id: 'coastal',
    name: 'Coastal Slate',
    slices: [
      '#0369A1',
      '#0F766E',
      '#1E40AF',
      '#334155',
      '#0284C7',
      '#115E59',
      '#2563EB',
      '#475569',
    ],
    rimColor: '#0F172A',
    pegColor: '#F1F5F9',
    pointerColor: '#F59E0B',
  },
  editorial: {
    id: 'editorial',
    name: 'Ink & Gold',
    slices: [
      '#18181B',
      '#B45309',
      '#3F3F46',
      '#991B1B',
      '#27272A',
      '#0F766E',
      '#52525B',
      '#A16207',
    ],
    rimColor: '#09090B',
    pegColor: '#FDE68A',
    pointerColor: '#D97706',
  },
};

export const WHEEL_THEME_LIST: WheelTheme[] = Object.values(WHEEL_THEMES);

export const SAMPLE_LISTS: { id: string; label: string; names: string[] }[] = [
  {
    id: 'team',
    label: 'Team Standup',
    names: [
      'Maya Lin',
      'Devon Brooks',
      'Priya Nair',
      'Lucas Alvarez',
      'Hannah Park',
      'Tariq Hassan',
      'Chloe Bennett',
      'Owen Sato',
    ],
  },
  {
    id: 'raffle',
    label: 'Raffle Prizes',
    names: [
      'Noise-Canceling Headphones',
      'Espresso Machine',
      '$100 Gift Card',
      'Mechanical Keyboard',
      'Weekend Getaway Voucher',
      'Portable Speaker',
      'Desk Lamp',
      'Bonus Day Off',
    ],
  },
  {
    id: 'lunch',
    label: 'Lunch Spots',
    names: [
      'Ramen Bar',
      'Mediterranean Grill',
      'Wood-Fired Pizza',
      'Thai Street Kitchen',
      'Poke & Sushi',
      'Taco Cantina',
    ],
  },
  {
    id: 'classroom',
    label: 'Classroom Roster',
    names: [
      'Aiden',
      'Beatrice',
      'Caleb',
      'Dahlia',
      'Ethan',
      'Fiona',
      'Gabriel',
      'Harper',
      'Isaac',
      'Juno',
    ],
  },
];

export const DEFAULT_ENTRIES: string[] = SAMPLE_LISTS[0].names;

export const DEFAULT_WHEEL_SETTINGS: WheelSettings = {
  eventName: '',
  allowRepeatWinners: false,
  spinDurationSeconds: 8,
  maxVisibleNames: null,
  suspenseRollback: true,
  themeId: 'studio',
  showConfetti: true,
  idleSpin: true,
};

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  muted: false,
  volume: 0.75,
  tickPreset: 'wood-peg',
  winnerPreset: 'fanfare',
  tickSynth: {
    frequency: 620,
    waveform: 'triangle',
    decay: 0.05,
  },
  winnerSynth: {
    frequency: 523,
    waveform: 'triangle',
    decay: 0.65,
  },
  customTickFile: null,
  customWinnerFile: null,
};

/**
 * Returns WCAG-accessible text color (#FFFFFF or #111827) for a given hex fill.
 */
export function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.52 ? '#111827' : '#FFFFFF';
}
