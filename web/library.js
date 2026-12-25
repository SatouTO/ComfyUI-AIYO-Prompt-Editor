import { normalize } from "./prompt.js";

const groups = {
    "光影": "backlighting 逆光|soft lighting 柔和光线|sunlight 阳光|golden hour 黄金时刻|rim light 轮廓光|dappled sunlight 斑驳日光|volumetric lighting 体积光|cinematic lighting 电影光效|light rays 光束|moonlight 月光|bloom 辉光|shadows 阴影|lens flare 镜头光晕|neon lights 霓虹灯|warm lighting 暖光|dramatic lighting 戏剧性光照",
    "构图": "portrait 肖像|close-up 特写|full body 全身|upper body 半身|from above 俯视|from below 仰视|from side 侧面视角|from behind 背面视角|looking at viewer 看向观众|dutch angle 倾斜构图|wide shot 远景|wide angle 广角|depth of field 景深|bokeh 焦外光斑|blurry background 模糊背景|centered 居中构图|cowboy shot 大腿以上构图|profile 侧脸",
    "人物": "solo 单人|1girl 一位女孩|1boy 一位男孩|2girls 两位女孩|smile 微笑|blush 脸红|sitting 坐姿|standing 站立|walking 行走|running 奔跑|lying 躺卧|yokozuwari 侧身坐|arms up 举起双臂|closed eyes 闭眼|open mouth 张嘴|looking away 移开视线|looking back 回眸|holding flower 手持花朵|long hair 长发|short hair 短发|hair down 披发|ponytail 马尾|twintails 双马尾|black hair 黑发|white hair 白发|silver hair 银发|blonde hair 金发|pink hair 粉发|blue hair 蓝发|brown hair 棕发|blue eyes 蓝眼睛|red eyes 红眼睛|green eyes 绿眼睛|purple eyes 紫眼睛|bright pupils 明亮瞳孔|bangs 刘海|cat ears 猫耳|barefoot 赤脚|hoodie 卫衣|white dress 白色连衣裙|dress 连衣裙|choker 颈饰|ribbon 丝带|hat 帽子|glasses 眼镜",
    "场景": "outdoors 室外|indoors 室内|sky 天空|blue sky 蓝天|clouds 云朵|cloud 云|white clouds 白云|sunset 日落|sunrise 日出|night 夜晚|starry sky 星空|day 白天|rain 雨|snow 雪|fog 雾气|sea 大海|ocean 海洋|beach 海滩|lake 湖泊|water 水|mountains 群山|mountain 山峰|forest 森林|tree 树木|flower 花朵|flowers 鲜花|cherry blossoms 樱花|petals 花瓣|flower field 花田|grass 草地|wind 风|city 城市|street 街道|window 窗户|bed 床|bed sheet 床单|bedroom 卧室|on bed 在床上|simple background 简洁背景|white background 白色背景|black background 黑色背景|cat 猫|dog 狗",
    "风格": "masterpiece 杰作|best quality 最佳品质|high quality 高品质|highres 高分辨率|highly detailed 丰富细节|absurdres 超高分辨率|detailed eyes 精致眼睛|anime 动漫|anime style 动漫风格|illustration 插画|watercolor 水彩|oil painting 油画|sketch 素描|lineart 线稿|pixel art 像素画|realistic 写实|photorealistic 照片级写实|cinematic 电影感|vibrant colors 鲜艳色彩|pastel colors 柔和色彩|monochrome 单色|fantasy 奇幻|cyberpunk 赛博朋克|film grain 胶片颗粒",
    "负面": "low quality 低质量|worst quality 最差品质|lowres 低分辨率|bad anatomy 人体结构错误|bad hands 手部错误|extra fingers 多余手指|missing fingers 缺少手指|extra limbs 多余肢体|blurry 模糊|out of focus 失焦|jpeg artifacts 压缩噪点|watermark 水印|signature 签名|text 文字|logo 标志|cropped 裁切|duplicate 重复",
};
export const categories = [...Object.keys(groups), "自定义"];
export const library = Object.entries(groups).flatMap(([group, words]) =>
    words.split("|").map(entry => {
        const pos = entry.lastIndexOf(" ");
        return { en: entry.slice(0, pos), zh: entry.slice(pos + 1), group };
    })
);

export function dictionary(entries) {
    const index = new Map();
    for (const pair of entries) {
        index.set(normalize(pair.en), pair);
        index.set(pair.zh, pair);
    }
    return index;
}

export function importTerms(input) {
    return input.trim().split(/\r?\n/).map((line, i) => {
        const [en, zh] = line.trim().split(/\s*[\t,，=]\s*/);
        if (!en || !zh || /[\u3400-\u9fff]/.test(en) || /[a-zA-Z]/.test(zh) || !/\p{Script=Han}/u.test(zh)) {
            throw Error(`请检查第 ${i + 1} 行，每行填写「英文, 中文」。`);
        }
        return { en, zh, group: "自定义" };
    });
}
