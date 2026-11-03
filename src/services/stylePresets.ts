/**
 * 项目统一画风：按「呈现媒介 × 题材底色 × 年代地域 × 影像质感」四维组合。
 *
 * 每个维度单选，组合后的英文短语存入 project.imageStyle（后端上限 200 字符）。
 * 四个维度都留空表示恢复默认画风。这样既能覆盖动画/实拍/水墨等不同媒介，
 * 也能在同一媒介下切换古装、都市、悬疑、年代等不同作品气质。
 */

export type StyleGroupId = 'medium' | 'genre' | 'era' | 'texture';

export interface StylePreset {
  id: string;
  label: string;
  prompt: string;
}

export interface StyleGroup {
  id: StyleGroupId;
  label: string;
  hint: string;
  presets: StylePreset[];
}

export type StyleSelection = Partial<Record<StyleGroupId, string>>;

export const STYLE_PROMPT_LIMIT = 200;

export const STYLE_GROUPS: StyleGroup[] = [
  {
    id: 'medium',
    label: '呈现媒介',
    hint: '决定画面是动画、真人还是手绘质感',
    presets: [
      { id: 'anime', label: '2D 动画', prompt: '2D anime, cel shading, clean lineart' },
      {
        id: 'chinese-comic',
        label: '国漫厚涂',
        prompt: 'Chinese comic, painterly thick-paint rendering',
      },
      {
        id: 'american-toon',
        label: '美式动画',
        prompt: 'American animation, bold shapes, expressive',
      },
      {
        id: '3d-animation',
        label: '3D 动画',
        prompt: '3D animation, stylized CGI, soft lighting',
      },
      {
        id: 'cgi-real',
        label: '写实 CG',
        prompt: 'photorealistic 3D CGI, cinematic lighting',
      },
      {
        id: 'live-action',
        label: '真人实拍',
        prompt: 'live-action film still, cinematic photography',
      },
      {
        id: 'ink',
        label: '水墨国风',
        prompt: 'Chinese ink painting, expressive brushwork',
      },
      {
        id: 'storybook',
        label: '手绘绘本',
        prompt: 'hand-painted storybook, gouache texture',
      },
      { id: 'comic', label: '美漫线稿', prompt: 'comic book art, ink lineart, halftone' },
      {
        id: 'stop-motion',
        label: '定格黏土',
        prompt: 'stop-motion, handmade clay textures',
      },
      { id: 'pixel', label: '像素艺术', prompt: 'pixel art, limited palette' },
    ],
  },
  {
    id: 'genre',
    label: '题材底色',
    hint: '决定服装、场景与人物气质的默认方向',
    presets: [
      {
        id: 'costume',
        label: '古装',
        prompt: 'historical Chinese setting, hanfu costumes',
      },
      {
        id: 'wuxia',
        label: '武侠仙侠',
        prompt: 'wuxia fantasy, flowing robes, misty mountains',
      },
      {
        id: 'urban',
        label: '现代都市',
        prompt: 'modern urban setting, contemporary dress',
      },
      {
        id: 'mystery',
        label: '悬疑犯罪',
        prompt: 'suspense atmosphere, deep shadows',
      },
      {
        id: 'scifi',
        label: '科幻未来',
        prompt: 'futuristic sci-fi setting, advanced tech',
      },
      {
        id: 'fantasy',
        label: '奇幻魔法',
        prompt: 'high fantasy setting, magical atmosphere',
      },
      {
        id: 'campus',
        label: '青春校园',
        prompt: 'youth campus setting, school life',
      },
      {
        id: 'rural',
        label: '乡村年代',
        prompt: 'rural period setting, earthy villages',
      },
      {
        id: 'war',
        label: '战争史诗',
        prompt: 'war-torn setting, gritty battlefield',
      },
      {
        id: 'republican',
        label: '民国',
        prompt: 'Republican-era China, 1930s streets',
      },
    ],
  },
  {
    id: 'era',
    label: '年代地域',
    hint: '借用特定地区与时代的影像审美',
    presets: [
      {
        id: 'hk90',
        label: '90 年代香港',
        prompt: '1990s Hong Kong cinema look, neon streets',
      },
      {
        id: 'shaw80',
        label: '80 年代邵氏',
        prompt: '1980s Shaw Brothers film look, vintage grade',
      },
      {
        id: 'jp-drama',
        label: '日剧',
        prompt: 'Japanese TV drama look, soft natural light',
      },
      {
        id: 'hollywood',
        label: '好莱坞',
        prompt: 'Hollywood blockbuster look, epic scale',
      },
      {
        id: 'cn-drama',
        label: '国产剧',
        prompt: 'Chinese TV drama look, realistic production',
      },
      {
        id: 'kdrama',
        label: '韩剧',
        prompt: 'Korean drama look, soft romantic light',
      },
      {
        id: 'euro-film',
        label: '欧洲文艺片',
        prompt: 'European art-house look, muted natural tones',
      },
    ],
  },
  {
    id: 'texture',
    label: '影像质感',
    hint: '决定光线、色彩与后期质感',
    presets: [
      { id: 'film', label: '胶片颗粒', prompt: '35mm film grain, cinematic grade' },
      { id: 'low-sat', label: '低饱和', prompt: 'desaturated palette, muted tones' },
      { id: 'neon', label: '霓虹夜色', prompt: 'neon lighting, high-contrast night colors' },
      { id: 'warm', label: '暖调自然', prompt: 'warm natural light, earthy palette' },
      { id: 'cold', label: '冷峻高对比', prompt: 'cool tones, high contrast, deep shadows' },
      { id: 'soft', label: '柔光唯美', prompt: 'soft diffused light, pastel palette' },
      { id: 'vivid', label: '浓烈高饱和', prompt: 'vivid saturated colors, high dynamic range' },
      { id: 'chiaroscuro', label: '戏剧光影', prompt: 'dramatic chiaroscuro lighting' },
    ],
  },
];

/** 未设置画风时的默认值（与后端 DEFAULT_IMAGE_STYLE 一致）。 */
export const DEFAULT_STYLE_PROMPT =
  '2D anime illustration style, clean lineart, soft shading, consistent character design';

/** 兼容旧版扁平预设：只用于展示历史项目，选中后会按新四维重新组合。 */
const LEGACY_PRESETS: Record<string, string> = {
  '1990s Hong Kong cinema style, cinematic film look, moody neon-lit streets': '九十年代香港',
  '1980s Shaw Brothers studio film style, vintage cinematic color grading': '80 年代邵氏电影',
  'Hollywood blockbuster film style, epic cinematic lighting, photorealistic': '好莱坞大片',
  'modern urban TV drama style, contemporary realistic look, natural lighting': '现代都市剧',
  'rural drama series style, warm naturalistic tones, earthy color palette': '乡村电视剧',
  'photorealistic, ultra detailed, high definition live-action portrait style': '高清写实',
  'Japanese TV drama style, soft natural lighting, clean cinematography': '日本电视剧',
  'Japanese anime style, cel shading, clean lineart, vivid colors': '日漫风格',
  '3D animation movie style, stylized CGI character render, soft global illumination': '3D 动画',
};

function presetOf(group: StyleGroup, id: string | undefined): StylePreset | undefined {
  if (!id) return undefined;
  return group.presets.find((preset) => preset.id === id);
}

export function composeStyle(selection: StyleSelection): string {
  const prompt = STYLE_GROUPS.map((group) => presetOf(group, selection[group.id])?.prompt)
    .filter((part): part is string => Boolean(part))
    .join(', ');
  return prompt.slice(0, STYLE_PROMPT_LIMIT);
}

export function parseStyle(style: string): StyleSelection {
  const text = style.trim();
  const selection: StyleSelection = {};
  if (!text) return selection;
  for (const group of STYLE_GROUPS) {
    const matched = group.presets.find((preset) => text.includes(preset.prompt));
    if (matched) selection[group.id] = matched.id;
  }
  return selection;
}

/** 字符串是否恰好等于一次四维组合（顺序、分隔符都一致）。 */
export function isComposedStyle(style: string): boolean {
  const text = style.trim();
  if (!text) return true;
  return composeStyle(parseStyle(text)) === text;
}

export function styleLabelOf(style: string): string {
  const text = style.trim();
  if (!text) return '默认（2D 动画）';

  const selection = parseStyle(text);
  const labels = STYLE_GROUPS.map((group) => presetOf(group, selection[group.id])?.label).filter(
    (label): label is string => Boolean(label),
  );
  if (labels.length > 0 && isComposedStyle(text)) return labels.join(' · ');

  const legacy = LEGACY_PRESETS[text];
  if (legacy) return `旧版 · ${legacy}`;

  return '自定义';
}
