export type ColorThemeId =
  | 'lavender'
  | 'blush'
  | 'sage'
  | 'sky'
  | 'peach'
  | 'mint'
  | 'lilac';

export interface ColorThemeOption {
  id: ColorThemeId;
  name: string;
  swatch: string;
  backdropPreview: string;
}

export const COLOR_THEMES: ColorThemeOption[] = [
  {
    id: 'lavender',
    name: 'Lavender',
    swatch: '#5446D9',
    backdropPreview: '#DAD4FC',
  },
  {
    id: 'blush',
    name: 'Blush',
    swatch: '#C24A72',
    backdropPreview: '#F9D6E0',
  },
  {
    id: 'sage',
    name: 'Sage',
    swatch: '#3E7A60',
    backdropPreview: '#CFE7D8',
  },
  {
    id: 'sky',
    name: 'Sky',
    swatch: '#2F6FB5',
    backdropPreview: '#CBE3FA',
  },
  {
    id: 'peach',
    name: 'Peach',
    swatch: '#C4623E',
    backdropPreview: '#FBDAC7',
  },
  {
    id: 'mint',
    name: 'Mint',
    swatch: '#277F79',
    backdropPreview: '#C5EAE5',
  },
  {
    id: 'lilac',
    name: 'Lilac',
    swatch: '#7E4D9E',
    backdropPreview: '#E9D3F5',
  },
];

export const DEFAULT_COLOR_THEME: ColorThemeId = 'lavender';

export function isValidColorTheme(value: unknown): value is ColorThemeId {
  return (
    typeof value === 'string' &&
    COLOR_THEMES.some((theme) => theme.id === value)
  );
}
