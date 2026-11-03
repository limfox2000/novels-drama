/** 项目统一画风预设：label 给人看，prompt 是实际存入项目 imageStyle 的英文生图描述。 */

export interface StylePreset {
  label: string;
  prompt: string;
}

export const STYLE_PRESETS: StylePreset[] = [
  { label: '九十年代香港', prompt: '1990s Hong Kong cinema style, cinematic film look, moody neon-lit streets' },
  { label: '80年代邵氏电影', prompt: '1980s Shaw Brothers studio film style, vintage cinematic color grading' },
  { label: '好莱坞大片', prompt: 'Hollywood blockbuster film style, epic cinematic lighting, photorealistic' },
  { label: '现代都市剧', prompt: 'modern urban TV drama style, contemporary realistic look, natural lighting' },
  { label: '乡村电视剧', prompt: 'rural drama series style, warm naturalistic tones, earthy color palette' },
  { label: '高清写实', prompt: 'photorealistic, ultra detailed, high definition live-action portrait style' },
  { label: '日本电视剧', prompt: 'Japanese TV drama style, soft natural lighting, clean cinematography' },
  { label: '日漫风格', prompt: 'Japanese anime style, cel shading, clean lineart, vivid colors' },
  { label: '3D 动画', prompt: '3D animation movie style, stylized CGI character render, soft global illumination' },
];

/** 未设置画风时的默认值（与后端 DEFAULT_IMAGE_STYLE 一致）。 */
export const DEFAULT_STYLE_PROMPT = '2D anime illustration style, clean lineart, soft shading, consistent character design';

export function styleLabelOf(style: string): string {
  if (!style.trim()) return '默认（2D 动画）';
  const preset = STYLE_PRESETS.find((item) => item.prompt === style);
  if (preset) return preset.label;
  return '自定义';
}
