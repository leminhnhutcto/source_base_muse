"use strict";

/**
 * Story Studio Skill Engine for Consistent Video Studio (Video Đồng Nhất)
 * End-to-end storytelling workflow:
 *   1. Dual Narrative Engine: Historical Narrative (T1..T6 structures) & Character Biography (T-Shaped Fate Arc + Multi-Episode)
 *   2. 3-Second Opening Hook Engine (Numbers Chain, Destiny Duality, Paradox Scene, Ending-First Question, Time-Place Action, Historical Mystery)
 *   3. 3 Visual Art Systems + Chronological Era & Age-Stage Consistency Lock (Historical Realism, Impasto Graphic Novel, Monochrome Archival Cinema)
 *   4. Audio-First Storyboard Pacing, Semantic Voice-to-Scene Alignment, Smooth Camera Push/Pull + Cut-Punch Curves, and .SRT / Timeline Plan Export
 */

const STORY_STUDIO_VISUAL_STYLES = {
  historical_realism: {
    id: "historical_realism",
    icon: "🏞️",
    titleVi: "Điện Ảnh Lịch Sử Tả Thực (Historical Realism)",
    shortVi: "Chất phim lịch sử tả thực + chiều sâu sơn dầu cổ điển mờ, trang phục & bối cảnh chuẩn niên đại.",
    promptSpecEn:
      "Realistic historical narrative cinema frame blended with classical matte oil-painting depth, authentic facial bone structure and natural age texture, restrained expressive gaze and hand gestures, period-accurate fabric weight, wood, paper and metal materials, low-to-medium desaturated slate-charcoal-ochre-faded indigo palette with subtle antique gold accents, natural directional window/overcast/lantern lighting, single coherent physical space, clean low-clutter lower-third for subtitles, no plastic AI skin, no modern anachronisms, no text or watermarks.",
  },
  historical_comic: {
    id: "historical_comic",
    icon: "🖌️",
    titleVi: "Tranh Truyện Sơn Dày Kịch Tính (Impasto Graphic)",
    shortVi: "Mảng khối điêu khắc giàu kịch tính, nét cọ sơn dày thủ công, tông vàng cổ · nâu cháy · hổ phách điện ảnh.",
    promptSpecEn:
      "Dramatic historical impasto graphic-novel cinema painting, realistic human proportions with sculptural chiaroscuro facial planes, visible textured broken brushstrokes shaping clouds, stone, timber and flowing garments while keeping faces and hands crisp and readable, limited antique gold, ochre, burnt umber, charcoal and muted crimson palette, strong directional side/rim light separating subject from deep shadows, single unified scene without panel borders, no chibi, no anime cel-shading, no comic speech bubbles, no text or watermarks.",
  },
  monochrome_narrative: {
    id: "monochrome_narrative",
    icon: "📷",
    titleVi: "Tư Liệu Đen Trắng Điện Ảnh (Monochrome Cinema)",
    shortVi: "Đen trắng thuần khiết chất phim nhựa 35mm, dải xám giàu chiều sâu, khóa đúng độ tuổi nhân vật theo dòng thời gian.",
    promptSpecEn:
      "Pure true monochrome black-and-white archival biography cinema still (zero sepia, yellow or blue tint), silver-halide 35mm photographic realism, rich nuanced midtones, deep blacks retaining fabric texture and soft non-clipped highlights, authentic facial bone structure with chronological age-stage progression, natural window/side diffused light, subtle 35mm film grain, uncluttered lower-third, no oil brushstrokes, no beauty-filter plastic skin, no subtitles or watermarks.",
  },
};

const STORY_STUDIO_TRACKS = [
  {
    id: "historical_narrative",
    icon: "📜",
    titleVi: "Kể Chuyện Lịch Sử & Sự Kiện Chiều Sâu",
    shortDescVi:
      "Mở đầu bằng nghịch lý hoặc câu hỏi lịch sử có thật, dẫn dắt bằng hành động · quyết định · hệ quả nhân quả và giải đáp trọn vẹn ở cuối phim.",
  },
  {
    id: "character_biography",
    icon: "👤",
    titleVi: "Kể Chuyện Nhân Vật Đời Thực & Chân Dung Huyền Thoại",
    shortDescVi:
      "Cấu trúc chữ T hồi ức vận mệnh: Mở đầu 3s chấn động → Xuất thân → Đỉnh cao → Bước ngoặt biến cố → Bản lĩnh vượt nghịch cảnh → Câu kết đắt giá.",
  },
];

const STORY_STUDIO_STRUCTURES = [
  {
    id: "t1_fate_flashback",
    track: "historical_narrative",
    titleVi: "T1 · Hồi Ức Vận Mệnh (Kết cục nghịch lý ➔ Quay về bước ngoặt ➔ Cái giá lựa chọn)",
  },
  {
    id: "t2_dilemma_breakdown",
    track: "historical_narrative",
    titleVi: "T2 · Giải Mã Thế Kẹt (Mâu thuẫn sinh tử ➔ Hai ngả đường & Ràng buộc ➔ Hệ quả dây chuyền)",
  },
  {
    id: "t3_cross_era_compare",
    track: "historical_narrative",
    titleVi: "T3 · Đối Chiếu Chủ Đề (Một thước đo chung ➔ Dữ kiện riêng từng nhân vật ➔ Kết luận sắc bén)",
  },
  {
    id: "t4_merit_reappraisal",
    track: "historical_narrative",
    titleVi: "T4 · Đánh Giá Lại Công Trạng (Nhận định quen thuộc ➔ Công cuộc thực tế ➔ Ai gánh chi phí)",
  },
  {
    id: "t5_artifact_heritage",
    track: "historical_narrative",
    titleVi: "T5 · Bí Ẩn Cổ Vật & Công Trình (Bài toán thời xưa ➔ Giải pháp kỹ thuật ➔ Di sản còn lại)",
  },
  {
    id: "t6_folklore_legend",
    track: "historical_narrative",
    titleVi: "T6 · Dân Gian & Truyền Thuyết (Thử thách kỳ lạ ➔ Quan sát phá giải ➔ Biến hóa & Kết cục)",
  },
  {
    id: "bio_single",
    track: "character_biography",
    titleVi: "Chữ T · Tập Đơn Trọn Vẹn (Mở đầu 3s ➔ Đỉnh cao ➔ Biến cố ➔ Bản lĩnh ➔ Câu kết đắt giá)",
  },
  {
    id: "bio_ep1",
    track: "character_biography",
    titleVi: "Series Tập 1/3 · Thiết Lập Thân Phận & Đỉnh Cao Rực Rỡ (Cuối tập mở ra biến cố lớn)",
  },
  {
    id: "bio_ep2",
    track: "character_biography",
    titleVi: "Series Tập 2/3 · Đi Sâu Vào Biến Cố & Cảnh Đời Thật (Mật độ cảm xúc cao nhất)",
  },
  {
    id: "bio_ep3",
    track: "character_biography",
    titleVi: "Series Tập 3/3 · Bước Ngoặt Cuối · Sự Kiên Định & Di Sản Hậu Thế Ghi Nhớ",
  },
];

const STORY_STUDIO_HOOK_TYPES = [
  {
    id: "auto_best",
    titleVi: "✨ Tự chọn Mở đầu 3s cuốn hút nhất theo chủ đề",
    formulaVi: "Tự phân tích dữ kiện để chọn kiểu mở đầu giữ chân người xem cao nhất ngay từ giây 0.0s.",
  },
  {
    id: "numbers_bomb",
    titleVi: "🔢 Loại A · Chuỗi Con Số Định Mệnh",
    formulaVi: "[Dấu mốc/Tuổi 1]..., [Dấu mốc/Tuổi 2]..., [Bước ngoặt/Con số chấn động]... trước khi xướng tên nhân vật.",
  },
  {
    id: "destiny_duality",
    titleVi: "⚖️ Loại B · Hai Nửa Cuộc Đời Đối Lập",
    formulaVi: "Cả cuộc đời gói gọn trong hai thái cực trái ngược: một nửa rực rỡ huy hoàng, một nửa bão giông nghiệt ngã.",
  },
  {
    id: "paradox_scene",
    titleVi: "⚡ Loại C · Khung Cảnh Nghịch Lý Hiện Trường",
    formulaVi: "Đặt một hình ảnh cụ thể đối lập hoàn toàn với địa vị/danh tiếng lên giây đầu tiên, rồi mới hé lộ thân phận.",
  },
  {
    id: "ending_first_question",
    titleVi: "🕯️ Loại D · Đặt Kết Cục Lên Đầu + Câu Hỏi Lớn",
    formulaVi: "Khoảnh khắc bình thường ngay trước đêm biến cố -> Kết cục bất ngờ -> Câu hỏi khiến khán giả phải xem tiếp.",
  },
  {
    id: "time_place_action",
    titleVi: "📍 Loại E · Thời Điểm · Địa Điểm · Hành Động Mở Màn",
    formulaVi: "[Năm/Thời khắc], tại [Địa điểm cụ thể], một hành động lặng lẽ nhưng làm xoay chuyển toàn bộ cục diện.",
  },
  {
    id: "historical_mystery",
    titleVi: "❓ Truy Vấn Lịch Sử & Lật Lại Nhận Định Quen Thuộc",
    formulaVi: "Đưa ra chi tiết lịch sử trái ngược suy nghĩ số đông, khóa chặt lời hứa giải mã bằng chuỗi sự kiện nhân quả.",
  },
];

function normalizeStoryVisualStyleId(rawStyleId = "", fallback = "") {
  const cleaned = String(rawStyleId || "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  if (STORY_STUDIO_VISUAL_STYLES[cleaned]) return cleaned;
  if (cleaned === "keep_tool_style" || !cleaned) return fallback || "";
  return fallback || "";
}

function getStoryStudioCatalog() {
  return {
    version: "2.7.5",
    tracks: STORY_STUDIO_TRACKS,
    structures: STORY_STUDIO_STRUCTURES,
    hookTypes: STORY_STUDIO_HOOK_TYPES,
    visualStyles: Object.values(STORY_STUDIO_VISUAL_STYLES),
  };
}

function countSpokenWords(text = "") {
  const clean = String(text || "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/^(?:không\s*thoại|tắt\s*thoại|im\s*lặng|mute)\.?$/i, "")
    .trim();
  if (!clean) return 0;
  // Handle CJK characters if present as individual syllables + space-delimited Vietnamese/English words
  const cjkMatches = clean.match(/[\u4e00-\u9fff]/g) || [];
  const nonCjk = clean.replace(/[\u4e00-\u9fff]/g, " ").trim();
  const spaceTokens = nonCjk
    ? nonCjk.split(/\s+/).filter((tok) => /[a-zA-Z0-9À-ỹ]/i.test(tok))
    : [];
  return cjkMatches.length + spaceTokens.length;
}

function computeRecommendedWordBudget(durSec = 10, voiceSpeed = 1.0) {
  const d = Math.max(3, Math.min(180, Number(durSec) || 10));
  const spd = Math.max(0.65, Math.min(1.65, Number(voiceSpeed) || 1.0));
  // Natural Vietnamese narration averages ~2.55 spoken words/syllables per second at 1.0x
  const ideal = Math.round(d * 2.55 * spd);
  const minWords = Math.max(4, Math.round(d * 1.85 * spd));
  const maxWords = Math.max(minWords + 4, Math.round(d * 3.15 * spd));
  return { idealWords: ideal, minWords, maxWords, wordsPerSec: Number((2.55 * spd).toFixed(2)) };
}

function computeStoryCameraMotionSpec(sceneIndex = 0, totalScenes = 15, durSec = 10, framingHint = "") {
  const d = Math.max(3, Number(durSec) || 10);
  const hint = String(framingHint || "").toLowerCase();
  const isClosePortrait = /close[-\s]?up|cận\s*cảnh|chân\s*dung|portrait|gương\s*mặt/i.test(hint);
  const maxAmp = isClosePortrait ? 0.12 : 0.16;
  const rawAmp = Math.min(0.0065 * d, maxAmp);
  const amplitudePct = Number((Math.max(0.032, rawAmp) * 100).toFixed(1));
  const direction = sceneIndex % 2 === 0 ? "slow_push_in" : "slow_pull_back";
  const zoomStart = direction === "slow_push_in" ? 1.0 : Number((1 + amplitudePct / 100).toFixed(3));
  const zoomEnd = direction === "slow_push_in" ? Number((1 + amplitudePct / 100).toFixed(3)) : 1.0;
  const cutPunchEnabled = d >= 5;
  return {
    direction,
    directionVi:
      direction === "slow_push_in"
        ? `Đẩy máy chậm mượt (Slow Push-In +${amplitudePct}% phủ trọn ${d}s)`
        : `Kéo máy mở không gian chậm mượt (Slow Pull-Back -${amplitudePct}% phủ trọn ${d}s)`,
    amplitudePct,
    zoomStart,
    zoomEnd,
    cutPunch: cutPunchEnabled,
    punchOut: cutPunchEnabled ? 1.28 : 1.0,
    punchIn: cutPunchEnabled ? 1.5 : 1.0,
    promptDirectiveEn: `Continuous ease-in-out ${
      direction === "slow_push_in" ? "slow dolly push-in" : "slow dolly pull-back"
    } (${amplitudePct}% range across full ${d}s without mid-shot freeze)${
      cutPunchEnabled && sceneIndex < totalScenes - 1
        ? ", smooth end-beat focal settle ready for seamless cut continuity"
        : ""
    }`,
  };
}

function formatSrtTimestamp(secFloat = 0) {
  const totalMs = Math.max(0, Math.round(Number(secFloat || 0) * 1000));
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  const pad2 = (n) => String(n).padStart(2, "0");
  const pad3 = (n) => String(n).padStart(3, "0");
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)},${pad3(ms)}`;
}

function buildStoryOpeningHookCandidates(options = {}) {
  const topic = String(options.topic || "Hành trình nhân vật vượt qua nghịch cảnh").trim();
  const track = String(options.track || "historical_narrative").trim();
  const mainChar = String(options.mainCharacterName || "").trim();
  const subjectLabel = mainChar && !/^nhân vật\s*\d*$/i.test(mainChar) ? mainChar : topic;

  if (track === "character_biography") {
    return [
      {
        id: "paradox_scene",
        badgeVi: "⚡ Loại C · Khung Cảnh Nghịch Lý Hiện Trường",
        hookDialogueVi: `Giữa căn phòng lặng như tờ lúc nửa đêm, người từng đứng trên đỉnh cao danh vọng lại lặng lẽ gom từng trang bản thảo cũ bằng đôi bàn tay run rẩy. Bạn thử nghĩ xem, điều gì đã đưa câu chuyện "${subjectLabel}" đi qua khúc quanh nghiệt ngã đến vậy?`,
        visualOpeningVi: `Cận cảnh bàn tay dưới ánh đèn bàn ấm trong đêm tĩnh lặng, tạo độ tương phản cảm xúc mạnh ngay từ giây 0.0s.`,
      },
      {
        id: "numbers_bomb",
        badgeVi: "🔢 Loại A · Chuỗi Dấu Mốc Định Mệnh",
        hookDialogueVi: `Ba lần đứng trước ngã rẽ sinh tử, hàng chục năm kiên định giữa sóng gió thời cuộc để giữ trọn một lời thề duy nhất. Đằng sau hành trình "${subjectLabel}" là những góc khuất mà rất ít người từng được nghe trọn vẹn.`,
        visualOpeningVi: `Khung hình trung cảnh nhân vật đứng trầm tĩnh trước dòng thời gian ánh sáng bình minh chiếu xiên qua khung cửa.`,
      },
      {
        id: "destiny_duality",
        badgeVi: "⚖️ Loại B · Hai Nửa Cuộc Đời Đối Lập",
        hookDialogueVi: `Nửa đầu hành trình là hào quang rực rỡ ai cũng ngưỡng mộ, nửa sau lại là phép thử khắc nghiệt nhất của số phận. Và chính trong giông bão ấy, bản lĩnh thật sự của "${subjectLabel}" mới khắc sâu vào ký ức bao thế hệ.`,
        visualOpeningVi: `Bố cục ánh sáng tương phản nửa sáng ấm – nửa bóng đổ sâu, khóa thần thái kiên nghị của nhân vật từ khung đầu tiên.`,
      },
    ];
  }

  return [
    {
      id: "historical_mystery",
      badgeVi: "❓ Truy Vấn Lịch Sử & Nghịch Lý Mở Màn",
      hookDialogueVi: `Đứng trước bước ngoặt tưởng chừng không còn lối thoát của "${subjectLabel}", vì sao một quyết định đi ngược hoàn toàn dự đoán đương thời lại làm xoay chuyển toàn bộ cục diện về sau?`,
      visualOpeningVi: `Toàn cảnh không gian lịch sử chiều sâu điện ảnh lúc sương sớm, nhân vật trung tâm đứng trước bàn địa đồ / hiện trường quyết định ngay từ giây 0.0s.`,
    },
    {
      id: "time_place_action",
      badgeVi: "📍 Loại E · Thời Điểm · Địa Điểm · Hành Động",
      hookDialogueVi: `Đêm trước giờ khắc định đoạt của "${subjectLabel}", khi mọi ngả đường rút lui đều đã khép lại, chỉ một mệnh lệnh ngắn gọn được đưa ra nhưng mở đầu cho chuỗi hệ quả vang vọng suốt nhiều thế kỷ.`,
      visualOpeningVi: `Ánh đuốc / đèn dầu hắt lên gương mặt trầm tĩnh và vật chứng lịch sử trên bàn gỗ, mở màn trực diện vào hành động.`,
    },
    {
      id: "ending_first_question",
      badgeVi: "🕯️ Loại D · Kết Cục Đặt Trước + Giải Mã Nhân Quả",
      hookDialogueVi: `Nhiều người chỉ nhớ đến kết cục vang dội của "${subjectLabel}", nhưng rất ít ai để ý rằng toàn bộ ván cờ ấy đã được định đoạt từ một chi tiết nhỏ bị bỏ quên ngay buổi ban đầu.`,
      visualOpeningVi: `Cận cảnh đạo cụ biểu tượng của sự kiện rồi kéo máy chậm mở ra bối cảnh thời đại chân thực.`,
    },
  ];
}

function splitManuscriptBalancedAcrossScenes(manuscriptText = "", cardCount = 15) {
  const raw = String(manuscriptText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const targetN = Math.max(1, Math.min(30, Number(cardCount) || 15));
  if (!raw) return [];

  // Split into clean semantic clauses/sentences while preserving every word from start to finish
  const rawSentences = raw
    .split(/(?<=[.!?…。！？;；\n])\s+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  if (rawSentences.length === 0) return [raw];
  if (targetN === 1) return [rawSentences.join(" ")];

  // If fewer sentences than targetN, further split long clauses by comma/dash boundaries
  let units = [...rawSentences];
  if (units.length < targetN) {
    const expanded = [];
    for (const u of units) {
      if (expanded.length + (units.length - expanded.length) < targetN && u.length > 45) {
        const sub = u
          .split(/(?<=[,，、—–:])\s+/)
          .map((x) => x.trim())
          .filter(Boolean);
        expanded.push(...sub);
      } else {
        expanded.push(u);
      }
    }
    units = expanded.length > 0 ? expanded : units;
  }

  const totalChars = units.reduce((acc, s) => acc + s.length, 0) || 1;
  const buckets = [];
  let cursor = 0;

  for (let sceneIdx = 0; sceneIdx < targetN; sceneIdx += 1) {
    const remainingScenes = targetN - sceneIdx;
    const remainingUnits = units.length - cursor;
    if (remainingUnits <= 0) {
      buckets.push("");
      continue;
    }
    if (remainingScenes === 1) {
      buckets.push(units.slice(cursor).join(" ").trim());
      cursor = units.length;
      continue;
    }
    const remainingChars = units.slice(cursor).reduce((acc, s) => acc + s.length, 0);
    const idealBucketChars = remainingChars / remainingScenes;

    const picked = [];
    let accChars = 0;
    while (cursor < units.length) {
      const leftAfterPick = units.length - (cursor + 1);
      const scenesLeftAfter = remainingScenes - 1;
      picked.push(units[cursor]);
      accChars += units[cursor].length;
      cursor += 1;
      if (leftAfterPick <= scenesLeftAfter) break;
      if (accChars >= idealBucketChars * 0.88) {
        const nextLen = units[cursor] ? units[cursor].length : 0;
        if (Math.abs(accChars + nextLen - idealBucketChars) >= Math.abs(accChars - idealBucketChars)) {
          break;
        }
      }
    }
    buckets.push(picked.join(" ").trim());
  }

  // Ensure no empty trailing bucket by borrowing half of the longest bucket if needed
  for (let i = 0; i < buckets.length; i += 1) {
    if (!buckets[i]) {
      let longestIdx = 0;
      for (let j = 1; j < buckets.length; j += 1) {
        if (buckets[j].length > buckets[longestIdx].length) longestIdx = j;
      }
      const words = buckets[longestIdx].split(/\s+/).filter(Boolean);
      if (words.length >= 6) {
        const mid = Math.ceil(words.length / 2);
        const firstHalf = words.slice(0, mid).join(" ");
        const secondHalf = words.slice(mid).join(" ");
        if (longestIdx < i) {
          buckets[longestIdx] = firstHalf;
          buckets[i] = secondHalf;
        } else {
          buckets[i] = firstHalf;
          buckets[longestIdx] = secondHalf;
        }
      }
    }
  }

  return buckets.filter((b) => b !== undefined);
}

function compressDialogueToWordBudget(dialogue = "", maxWords = 30) {
  const clean = String(dialogue || "").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return clean;
  // Prefer cutting cleanly at a punctuation boundary near maxWords if possible
  const sliceText = words.slice(0, maxWords).join(" ");
  const lastPunct = Math.max(
    sliceText.lastIndexOf("."),
    sliceText.lastIndexOf(","),
    sliceText.lastIndexOf(";"),
    sliceText.lastIndexOf("?"),
    sliceText.lastIndexOf("!")
  );
  if (lastPunct >= Math.floor(sliceText.length * 0.68)) {
    return sliceText.slice(0, lastPunct + 1).trim();
  }
  return `${sliceText.replace(/[,;:\-–—]+$/, "").trim()}.`;
}

function parseDurationSecSimple(rawDur = "10s", fallback = 10) {
  const s = String(rawDur || "").trim().toLowerCase();
  if (!s) return fallback;
  const num = parseFloat(s.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(num) || num <= 0) return fallback;
  if (/\b(phút|phut|min|mins|m|p)\b/i.test(s) || s.endsWith("m") || s.endsWith("p")) {
    return Math.max(5, Math.min(600, Math.round(num * 60)));
  }
  return Math.max(5, Math.min(600, Math.round(num)));
}

function auditAndAlignStoryScenes(cards = [], options = {}) {
  const inputCards = Array.isArray(cards) ? cards : [];
  const defaultDurStr = String(options.cardDuration || "10s").trim();
  const aspectRatio = String(options.aspectRatio || "16:9").trim();
  const voiceSpeed = Math.max(0.7, Math.min(1.6, Number(options.voiceSpeed) || 1.0));
  const autoBalance = Boolean(options.autoBalance);
  const visualStyleId = normalizeStoryVisualStyleId(options.visualStyle || "", "");
  const visualStyleMeta = visualStyleId ? STORY_STUDIO_VISUAL_STYLES[visualStyleId] : null;

  let timelineCursorSec = 0;
  const updatedCards = [];
  const shotReports = [];
  const srtBlocks = [];
  const planShots = [];

  let balancedCount = 0;
  let denseCount = 0;
  let sparseCount = 0;
  let silentCount = 0;
  let totalWords = 0;

  let prevEndAnchor = "";

  for (let i = 0; i < inputCards.length; i += 1) {
    const rawCard = inputCards[i] || {};
    const durStr = String(rawCard.duration || defaultDurStr || "10s").trim();
    const durSec = parseDurationSecSimple(durStr, 10);
    const budget = computeRecommendedWordBudget(durSec, voiceSpeed);

    let dialogue = String(rawCard.dialogue || "").trim();
    let prompt = String(rawCard.prompt || "").trim();
    let backgroundNote = String(rawCard.backgroundNote || "").trim();
    let continuityBridge = String(rawCard.continuityBridge || "").trim();
    const shortTitle = String(rawCard.shortTitle || rawCard.title || `Cảnh ${i + 1}`)
      .replace(/^SCENE\s*\d+\s*:\s*/i, "")
      .trim();

    let wordCount = countSpokenWords(dialogue);
    let wasTrimmed = false;

    if (autoBalance && wordCount > budget.maxWords + 3) {
      dialogue = compressDialogueToWordBudget(dialogue, budget.maxWords);
      wordCount = countSpokenWords(dialogue);
      wasTrimmed = true;
    }

    const motion = computeStoryCameraMotionSpec(i, inputCards.length, durSec, `${prompt} ${backgroundNote}`);

    if (autoBalance) {
      if (!continuityBridge) {
        const endPose = `Nhân vật giữ khung hình ổn định cuối cảnh ${i + 1}, ánh sáng và hướng nhìn nối tiếp tự nhiên`;
        continuityBridge =
          i === 0
            ? `Mở đầu từ 0.0s khớp ngay câu thoại đầu -> Cuối cảnh dừng tại: ${endPose}`
            : `Mở đầu (0.0s) khớp 100% khung hình cuối SCENE ${i} (${prevEndAnchor || "giữ nguyên vị trí & ánh sáng"}) -> Cuối cảnh dừng tại: ${endPose}`;
      }
      if (prompt && !/slow dolly (?:push-in|pull-back)|Slow Push-In|Slow Pull-Back/i.test(prompt)) {
        prompt = `${prompt}\n[Camera & Nhịp Story Studio]: ${motion.promptDirectiveEn}.`;
      }
      if (visualStyleMeta && prompt && !prompt.includes(visualStyleMeta.promptSpecEn.slice(0, 34))) {
        prompt = `${prompt}\n[Visual Style Lock]: ${visualStyleMeta.promptSpecEn}`;
      }
    }

    prevEndAnchor = continuityBridge
      ? continuityBridge.split(/->|➔/).pop().replace(/^Cuối cảnh dừng tại\s*:\s*/i, "").trim().slice(0, 110)
      : `Khung cuối SCENE ${i + 1}`;

    const estSpeechSec = wordCount > 0 ? Number((wordCount / budget.wordsPerSec).toFixed(1)) : 0;
    let pacingStatus = "ok";
    let pacingNoteVi = `Chuẩn nhịp (${wordCount} từ ≈ ${estSpeechSec}s / khung ${durSec}s)`;

    if (wordCount === 0) {
      pacingStatus = "silent";
      silentCount += 1;
      pacingNoteVi = `Cảnh không lời thoại (0 từ / ${durSec}s — chỉ chạy hình & nhạc nền)`;
    } else if (wordCount > budget.maxWords + 2) {
      pacingStatus = "too_dense";
      denseCount += 1;
      pacingNoteVi = `Thoại hơi dài (${wordCount} từ ≈ ${estSpeechSec}s > ${durSec}s · Khuyến nghị ${budget.minWords}–${budget.maxWords} từ)`;
    } else if (wordCount < Math.max(4, budget.minWords - 4)) {
      pacingStatus = "too_sparse";
      sparseCount += 1;
      pacingNoteVi = `Thoại ngắn thoáng (${wordCount} từ ≈ ${estSpeechSec}s / ${durSec}s · Có khoảng nghỉ nhạc nền)`;
    } else {
      balancedCount += 1;
      if (wasTrimmed) {
        pacingNoteVi = `Đã cân nhịp chuẩn (${wordCount} từ ≈ ${estSpeechSec}s / ${durSec}s)`;
      }
    }

    const startSec = Number(timelineCursorSec.toFixed(2));
    const endSec = Number((timelineCursorSec + durSec).toFixed(2));
    timelineCursorSec = endSec;
    totalWords += wordCount;

    const hasSemanticVisual = Boolean(prompt && prompt.length >= 18);
    const frameZeroCovered = i > 0 || hasSemanticVisual;
    const semanticStatus = hasSemanticVisual ? "verified_text_anchor" : "needs_visual_prompt";

    if (dialogue && wordCount > 0) {
      srtBlocks.push(
        `${srtBlocks.length + 1}\n${formatSrtTimestamp(startSec)} --> ${formatSrtTimestamp(endSec)}\n${dialogue.replace(/^["“]+|["”]+$/g, "")}`
      );
    }

    planShots.push({
      shot_id: `S${String(i + 1).padStart(3, "0")}`,
      scene_number: i + 1,
      title: `SCENE ${i + 1}: ${shortTitle}`,
      start: startSec,
      end: endSec,
      duration_sec: durSec,
      narration: dialogue,
      word_count: wordCount,
      estimated_speech_sec: estSpeechSec,
      visual_anchor: backgroundNote || shortTitle,
      continuity_bridge: continuityBridge,
      camera_motion: {
        type: motion.direction,
        zoom: [motion.zoomStart, motion.zoomEnd],
        amplitude_pct: motion.amplitudePct,
        cut_punch: motion.cutPunch,
        punch_out: motion.punchOut,
        punch_in: motion.punchIn,
      },
      semantic_review_status: semanticStatus,
      pacing_status: pacingStatus,
    });

    shotReports.push({
      sceneNumber: i + 1,
      shortTitle,
      startSec,
      endSec,
      durationSec: durSec,
      wordCount,
      recommendedMinWords: budget.minWords,
      recommendedMaxWords: budget.maxWords,
      estimatedSpeechSec: estSpeechSec,
      pacingStatus,
      pacingNoteVi,
      semanticStatus,
      frameZeroCovered,
      cameraDirectionVi: motion.directionVi,
      cutPunch: motion.cutPunch,
    });

    updatedCards.push({
      ...rawCard,
      shortTitle,
      title: `SCENE ${i + 1}: ${shortTitle}`,
      dialogue,
      backgroundNote,
      continuityBridge,
      prompt,
      duration: durStr,
      aspectRatio: String(rawCard.aspectRatio || aspectRatio),
    });
  }

  const totalDurationSec = Number(timelineCursorSec.toFixed(1));
  const summaryVi = `Tổng ${inputCards.length} cảnh (${totalDurationSec}s · ${totalWords} từ · Tốc độ đọc ${voiceSpeed.toFixed(
    2
  )}x): ${balancedCount} cảnh chuẩn nhịp${denseCount > 0 ? `, ${denseCount} cảnh dày thoại` : ""}${
    sparseCount > 0 ? `, ${sparseCount} cảnh thoáng thoại` : ""
  }${silentCount > 0 ? `, ${silentCount} cảnh không lời` : ""} · Khớp khung 0.0s & vận máy Push/Pull tự động.`;

  return {
    cards: updatedCards,
    pacingReport: {
      ok: denseCount === 0,
      totalScenes: inputCards.length,
      totalDurationSec,
      totalWords,
      voiceSpeed,
      balancedCount,
      denseCount,
      sparseCount,
      silentCount,
      summaryVi,
      shots: shotReports,
    },
    srtText: srtBlocks.join("\n\n"),
    timelinePlan: {
      schema_version: 1,
      generator: "EM BÔNG AI · Story Studio Consistent Timeline",
      aspect_ratio: aspectRatio,
      resolution: aspectRatio === "9:16" ? "1080x1920" : aspectRatio === "1:1" ? "1080x1080" : "1920x1080",
      fps: 30,
      voice_speed: voiceSpeed,
      visual_style: visualStyleId || "cinematic_story",
      total_duration_sec: totalDurationSec,
      total_words: totalWords,
      shots: planShots,
    },
  };
}

function buildStoryStudioDirectorPrompt(options = {}) {
  const topic = String(options.topic || "").trim();
  const manuscriptText = String(options.manuscriptText || "").trim();
  const track = String(options.track || "historical_narrative").trim();
  const structureId = String(options.structureId || (track === "character_biography" ? "bio_single" : "t1_fate_flashback")).trim();
  const hookType = String(options.hookType || "auto_best").trim();
  const cardCount = Math.max(1, Math.min(30, Number(options.cardCount) || 15));
  const cardDuration = String(options.cardDuration || "10s").trim();
  const durSec = parseDurationSecSimple(cardDuration, 10);
  const voiceSpeed = Math.max(0.7, Math.min(1.6, Number(options.voiceSpeed) || 1.0));
  const aspectRatio = String(options.aspectRatio || "16:9").trim();
  const budget = computeRecommendedWordBudget(durSec, voiceSpeed);

  const visualStyleId = normalizeStoryVisualStyleId(options.visualStyle || "", "");
  const visualStyleObj = visualStyleId ? STORY_STUDIO_VISUAL_STYLES[visualStyleId] : null;
  const fallbackStyleDesc = String(options.fallbackStyleDesc || "").trim();
  const effectiveVisualSpec = visualStyleObj
    ? `${visualStyleObj.titleVi} — ${visualStyleObj.promptSpecEn}`
    : fallbackStyleDesc || STORY_STUDIO_VISUAL_STYLES.historical_realism.promptSpecEn;

  const structureObj =
    STORY_STUDIO_STRUCTURES.find((s) => s.id === structureId) || STORY_STUDIO_STRUCTURES[0];
  const hookObj =
    STORY_STUDIO_HOOK_TYPES.find((h) => h.id === hookType) || STORY_STUDIO_HOOK_TYPES[0];

  const trackRulesVi =
    track === "character_biography"
      ? `TUYẾN KỂ CHUYỆN NHÂN VẬT ĐỜI THỰC & CHÂN DUNG HUYỀN THOẠI (CẤU TRÚC CHỮ T):
- Cấu trúc bắt buộc: Mở đầu 3 giây gây chấn động (không báo tên khô khan ở chữ đầu tiên, phải dựng hình ảnh/dấu mốc trước rồi mới hé lộ nhân vật) -> Xuất thân & bước ngoặt đầu -> Đỉnh cao thành tựu cụ thể -> Bước ngoặt "Nhưng không ai ngờ..." -> Tái hiện biến cố bằng cảnh thật & đạo cụ chi tiết (tuyệt đối không tóm tắt chung chung, không phán xét đạo đức sáo rỗng) -> Kết cục điềm tĩnh & Câu kết đắt giá ("Giá trị thật sự của X không phải là Y, mà là Z").
- Ưu tiên sự thật & dữ kiện xác thực: Chỉ dùng con số/trích dẫn có căn cứ hoặc đúng dữ kiện người dùng cung cấp, không bịa đặt số liệu giả.`
      : `TUYẾN KỂ CHUYỆN LỊCH SỬ & SỰ KIỆN CHIỀU SÂU:
- Cấu trúc đang chọn: ${structureObj.titleVi}.
- Mở đầu đặt ngay một nghịch lý, tình thế tiến thoái lưỡng nan hoặc câu hỏi lịch sử cụ thể từ giây 0.0s.
- Thân bài đẩy mạch bằng hành động cụ thể, điều kiện thực tế, quyền hạn/lựa chọn và hệ quả dây chuyền (biến khái niệm trừu tượng thành hình ảnh nhìn thấy được như chiếc rương bạc cạn đáy, bức mật thư trên án gỗ, bước chân trong đêm sương).
- Đoạn kết giải đáp trọn vẹn câu hỏi đã mở ra ở Cảnh 1, không hô khẩu hiệu sáo rỗng, không bịa đặt chi tiết sai lệch niên đại.`;

  const manuscriptDirective = manuscriptText
    ? `\nVĂN BẢN / LỜI BÌNH GỐC NGƯỜI DÙNG CUNG CẤP (BẮT BUỘC BÁM SÁT & CHIA ĐỀU CÂN ĐỐI TỪ CÂU ĐẦU ĐẾN CÂU CUỐI QUA ĐÚNG ${cardCount} CẢNH — KHÔNG BỎ SÓT ĐOẠN CUỐI, KHÔNG DỒN CỤC VÀO 1-2 CẢNH CUỐI):\n"""\n${manuscriptText.slice(0, 12000)}\n"""\n`
    : "";

  const lockedCastSpecText = String(options.lockedCastSpecText || "").trim();
  const lockedBgSpecText = String(options.lockedBgSpecText || "").trim();
  const characterBible = String(options.characterBible || "").trim();
  const defaultVoiceLabel = String(options.defaultVoiceLabel || "Nữ kể chuyện điện ảnh").trim();
  const timeWindowGuide = String(options.timeWindowGuide || `0-${Math.round(durSec / 2)}s, ${Math.round(durSec / 2)}-${durSec}s`).trim();

  return `BỘ SKILL STORY STUDIO — ĐẠO DIỄN KỂ CHUYỆN LỊCH SỬ & NHÂN VẬT ĐỒNG NHẤT TOÀN DIỆN (v2.6.6)
Vai trò: Bạn là Tổng Đạo Diễn & Biên Kịch Story Studio chuyên sản xuất Phim Kể Chuyện Nhân Vật & Lịch Sử đồng nhất 100% từ kịch bản lời bình, khớp thời gian âm thanh (Audio-First), khảo cứu niên đại/độ tuổi đến chuyển động máy quay.

${trackRulesVi}

CÔNG THỨC MỞ ĐẦU 3 GIÂY VÀNG (SCENE 1):
- Kiểu Hook: ${hookObj.titleVi} — ${hookObj.formulaVi}
- Luật Khung Hình 0.0s (Audio-First Frame-0 Rule): Cảnh 1 bắt buộc mở hình ngay tại giây 0.0s bằng hành động/khung cảnh trực quan khớp 100% với câu thoại mở đầu. Tuyệt đối không vẽ trước kết quả của nửa câu sau khi lời bình chưa đọc tới!

4 QUY TẮC ĐỒNG NHẤT & KHỚP NGỮ NGHĨA STORY STUDIO:
1. KHÓA NHẬN DIỆN & ĐỘ TUỔI THEO NIÊN ĐẠI (CHRONOLOGICAL ERA & AGE LOCK): Khóa chặt gương mặt/cốt cách của từng nhân vật (NV1, NV2...), đồng thời trang phục, kiểu tóc, kiến trúc, ánh sáng và đạo cụ phải chuẩn xác theo thời kỳ/niên đại của cảnh đó (nếu câu chuyện trải qua thời trẻ -> trung niên -> tuổi già thì giữ nguyên cấu trúc gương mặt nhưng cập nhật độ tuổi hợp lý).
2. CÂN NHỊP LỜI THOẠI KHỚP ĐỘ DÀI CẢNH (AUDIO-FIRST PACING): Mỗi phân cảnh dài ${durSec} giây (tốc độ đọc ${voiceSpeed}x) -> Lời thoại mỗi SCENE phải dài khoảng ${budget.minWords}–${budget.maxWords} từ Tiếng Việt (trung bình ~${budget.idealWords} từ) để giọng đọc mượt tự nhiên như người thật, không bị gấp gáp hay thừa khoảng trống chết.
3. KHỚP NGỮ NGHĨA HÌNH ẢNH – LỜI THOẠI 100% (SEMANTIC ALIGNMENT): Hình ảnh trong mỗi SCENE phải minh họa đúng nhân vật, địa điểm và giai đoạn sự kiện đang được nói trong dòng Lời thoại của chính SCENE đó.
4. VẬN MÁY ĐỘNG & KHÓA MẠCH NỐI (SLOW PUSH/PULL + SEAMLESS CONTINUITY): Cảnh cuối phân cảnh trước = Mở đầu (0.0s) phân cảnh sau; luân phiên đẩy máy chậm (Slow Push-In) và kéo máy mở không gian (Slow Pull-Back) mượt từ đầu đến cuối cảnh, không đứng hình tĩnh.

Chủ đề / Yêu cầu sáng tạo: "${topic || "Chuyển thể văn bản thành bộ phân cảnh phim đồng nhất"}"${manuscriptDirective}
Thông số kỹ thuật bắt buộc:
- Số lượng phân cảnh: Chính xác ${cardCount} Cảnh (SCENE 1 đến SCENE ${cardCount}).
- Tỉ lệ khung hình: ${aspectRatio} | Thời lượng mỗi Cảnh: ${cardDuration} (${durSec} giây).
- Hệ Mỹ Thuật Khóa Xuyên Suốt: ${effectiveVisualSpec}
- Giọng đọc mặc định: ${defaultVoiceLabel}
${characterBible ? `- Hồ sơ khóa nhân vật hiện tại: ${characterBible}` : ""}
${lockedCastSpecText ? `- Dàn Nhân vật Tham chiếu đã khóa (BẮT BUỘC giữ đúng mã NV, tên, tính cách, giọng nói):\n${lockedCastSpecText}` : ""}
${lockedBgSpecText ? `- Bối cảnh Tham chiếu đã khóa:\n${lockedBgSpecText}` : ""}

ĐỊNH DẠNG ĐẦU RA CHUẨN CỦA TOOL (BẮT BUỘC TUÂN THỦ 100% — KHÔNG THÊM LỜI CHÀO NGOÀI CẤU TRÚC):
[CHARACTERS Description]
- NV1 (<Tên nhân vật 1>): <Mô tả chi tiết cốt cách khuôn mặt, độ tuổi/giai đoạn, kiểu tóc, trang phục chuẩn thời đại cố định 100%> | Tính cách: <Tính cách, thần thái, chiều sâu nội tâm> | Giọng nói: <Giọng nói cố định của NV1>
- NV2 (<Tên nhân vật 2 nếu có>): <Mô tả ngoại hình & trang phục chuẩn niên đại> | Tính cách: <Tính cách riêng> | Giọng nói: <Giọng nói cố định của NV2>
- Khóa thế giới & bối cảnh chung: <Niên đại/thời kỳ, kiến trúc, đạo cụ đặc trưng và bảng màu ${visualStyleObj ? visualStyleObj.titleVi : "điện ảnh"} đồng nhất xuyên suốt ${cardCount} cảnh>
[END CHARACTERS Description]

SCENE 1: <short title súc tích cho cảnh mở đầu Hook 3s>
Nhân vật: <Mã & Tên nhân vật, VD: NV1 (...)>
Giọng: <Giọng đọc của cảnh 1>
Bối cảnh: <Thời kỳ/niên đại, không gian, đạo cụ & ánh sáng cụ thể của cảnh 1>
Lời thoại: "<Câu mở đầu Hook 3s cuốn hút dài ${budget.minWords}–${budget.maxWords} từ khớp hoàn toàn với hình ảnh cảnh 1>"
Khóa mạch nối: Mở đầu từ 0.0s tại <bố cục khung đầu khớp chữ đầu tiên> -> Cuối cảnh dừng tại <tư thế, vị trí, ánh sáng & góc máy cuối SCENE 1 để nối sang SCENE 2>
<Mô tả hình ảnh & chuyển động chi tiết theo mốc giây (${timeWindowGuide}) bằng Tiếng Việt + thuật ngữ điện ảnh, tích hợp hệ mỹ thuật "${visualStyleObj ? visualStyleObj.id : "cinematic"}" và chuyển động máy Slow Push-In mượt suốt ${durSec}s, không chữ/watermark>
SCENE 2: <short title cảnh 2>
Nhân vật: <Mã & Tên nhân vật cảnh 2>
Giọng: <Giọng đọc khớp nhân vật cảnh 2>
Bối cảnh: <Không gian nối tiếp chuẩn niên đại cảnh 2>
Lời thoại: "<Câu thoại/lời bình cảnh 2 dài ${budget.minWords}–${budget.maxWords} từ nối mạch nhân quả>"
Khóa mạch nối: Mở đầu (0.0s) khớp 100% khung hình cuối SCENE 1 (<nhắc lại tư thế & góc máy cuối SCENE 1>) -> Cuối cảnh dừng tại <tư thế & góc máy cuối SCENE 2>
<Mô tả hình ảnh & chuyển động chi tiết cảnh 2 (${timeWindowGuide}) nối mượt từ khung cuối SCENE 1, vận máy Slow Pull-Back cân đối>
... (viết đầy đủ lần lượt đến hết SCENE ${cardCount}: <short title>)`;
}

function buildDeterministicStoryStudioStoryboard(options = {}) {
  const rawTopic = String(options.topic || "").trim();
  const manuscriptText = String(options.manuscriptText || "").trim();
  const topic =
    rawTopic ||
    (manuscriptText
      ? manuscriptText.split(/[.!?\n]/)[0].trim().slice(0, 68)
      : "Câu chuyện lịch sử & chân dung nhân vật vượt thời gian");
  const track = String(options.track || "historical_narrative").trim();
  const structureId = String(
    options.structureId || (track === "character_biography" ? "bio_single" : "t1_fate_flashback")
  ).trim();
  const hookType = String(options.hookType || "auto_best").trim();
  const count = Math.max(1, Math.min(30, Number(options.cardCount) || 15));
  const duration = String(options.cardDuration || "10s").trim();
  const durSec = parseDurationSecSimple(duration, 10);
  const voiceSpeed = Math.max(0.7, Math.min(1.6, Number(options.voiceSpeed) || 1.0));
  const aspectRatio = String(options.aspectRatio || "16:9").trim();
  const defaultVoice = String(
    options.characterVoice || (track === "character_biography" ? "female_story" : "male_epic")
  ).trim();
  const formatVoiceFn =
    typeof options.formatVoiceLabel === "function"
      ? options.formatVoiceLabel
      : (v) => v || "Giọng kể chuyện điện ảnh";
  const defaultVoiceLabel = formatVoiceFn(defaultVoice);

  const visualStyleId = normalizeStoryVisualStyleId(options.visualStyle || "", "historical_realism");
  const visualStyleObj =
    STORY_STUDIO_VISUAL_STYLES[visualStyleId] || STORY_STUDIO_VISUAL_STYLES.historical_realism;

  const masterChars = Array.isArray(options.masterCharacters) ? options.masterCharacters : [];
  const masterBgs = Array.isArray(options.masterBackgrounds) ? options.masterBackgrounds : [];
  const existingBible = String(options.characterBible || "").trim();

  const effectiveChars =
    masterChars.length > 0
      ? masterChars.map((mc, idx) => {
          const code = mc.code || `NV${idx + 1}`;
          const charName = String(mc.charName || mc.name || `Nhân vật ${idx + 1}`)
            .replace(/\.[a-z0-9]{2,4}$/i, "")
            .trim();
          const voiceCode = String(mc.voice || defaultVoice).trim();
          return {
            code,
            charName,
            personality:
              String(mc.personality || "").trim() ||
              "Thần thái điềm tĩnh, ánh mắt giàu nội lực, trang phục và cốt cách gương mặt khóa đồng nhất xuyên suốt các giai đoạn",
            voice: voiceCode,
            voiceLabel:
              formatVoiceFn(voiceCode) + (mc.voiceNote ? ` (${String(mc.voiceNote).trim()})` : ""),
          };
        })
      : [
          {
            code: "NV1",
            charName: rawTopic && rawTopic.length <= 34 ? rawTopic : "Nhân vật trung tâm",
            personality:
              track === "character_biography"
                ? "Kiên định, giàu chiều sâu nội tâm, thần thái chân thực qua từng chặng đường thăng trầm"
                : "Điềm tĩnh, quyết đoán trước thời cuộc, cốt cách gương mặt và phục trang khóa chuẩn niên đại",
            voice: defaultVoice,
            voiceLabel: defaultVoiceLabel,
          },
        ];

  const mainChar = effectiveChars[0];
  const hookCandidates = buildStoryOpeningHookCandidates({
    topic,
    track,
    hookType,
    mainCharacterName: mainChar.charName,
  });
  const selectedHook =
    hookCandidates.find((h) => h.id === hookType) || hookCandidates[0];

  const generatedProfileLines = effectiveChars
    .map(
      (ch) =>
        `- ${ch.code} (${ch.charName}): Khóa đồng nhất 100% cấu trúc gương mặt, cốt cách và trang phục chuẩn thời kỳ xuyên suốt ${count} cảnh | Tính cách: ${ch.personality} | Giọng nói: ${ch.voiceLabel}`
    )
    .join("\n");

  const worldLine = `- Khóa thế giới & bối cảnh chung: Không gian "${topic}" theo hệ mỹ thuật ${visualStyleObj.titleVi} — khóa đồng bộ niên đại, chất liệu đạo cụ, ánh sáng chiều sâu và bố cục 1/3 dưới thoáng sạch xuyên suốt ${count} phân cảnh.`;

  const characterBible =
    existingBible && /\bNV\d+\b/i.test(existingBible)
      ? `${existingBible}\n${worldLine}`
      : existingBible
      ? `${generatedProfileLines}\n- Khóa thế giới & bối cảnh chung: ${existingBible} (${visualStyleObj.titleVi})`
      : `${generatedProfileLines}\n${worldLine}`;

  // Build balanced manuscript segments if user supplied ready-made script
  const manuscriptSegments = manuscriptText
    ? splitManuscriptBalancedAcrossScenes(manuscriptText, count)
    : [];

  const bioStages = [
    {
      phase: "Mở Đầu 3s Gây Chấn Động (Hook)",
      eraStage: "Khoảnh khắc định mệnh mở màn",
      setting: `Không gian tĩnh lặng giàu chiều sâu của "${topic}", ánh sáng xiên qua khung cửa tách khối gương mặt và đôi bàn tay`,
      dialogue: selectedHook.hookDialogueVi,
      action: `Mở hình ngay từ 0.0s với khung cảnh đối lập giàu cảm xúc: ${mainChar.code} (${mainChar.charName}) xuất hiện với ánh mắt trầm tĩnh bên đạo cụ gắn liền cuộc đời, chưa vội phô diễn mà cuốn người xem vào câu hỏi số phận`,
      endPose: `${mainChar.code} ngước ánh mắt nhìn về khoảng sáng phía khung cửa ở trung cảnh (medium shot)`,
    },
    {
      phase: "Xuất Thân & Khởi Điểm Gian Khó",
      eraStage: "Giai đoạn thời trẻ & xuất phát điểm",
      setting: `Bối cảnh buổi đầu mộc mạc chuẩn thời kỳ của "${topic}", chất liệu gỗ, giấy và vải thô chân thực dưới ánh sáng ban ngày dịu`,
      dialogue: `Ít ai biết rằng từ những năm tháng khởi đầu đầy thiếu thốn ấy, từng bước đi đầu tiên đã rèn nên ý chí không bao giờ khuất phục trước nghịch cảnh.`,
      action: `Tái hiện cảnh đời thực thời trẻ: ${mainChar.code} chăm chú rèn luyện và làm việc giữa không gian giản dị, từng cử chỉ tay và nếp áo phản ánh đúng hoàn cảnh xuất thân`,
      endPose: `${mainChar.code} khép lại trang sổ/đạo cụ trên bàn, đứng thẳng ở góc máy nghiêng 3/4`,
    },
    {
      phase: "Đỉnh Cao Rực Rỡ & Dấu Ấn Tài Năng",
      eraStage: "Giai đoạn trưởng thành & tỏa sáng",
      setting: `Không gian trang trọng thời kỳ đỉnh cao của "${topic}", ánh sáng ấm áp tôn vinh chiều sâu không gian và thần thái nhân vật`,
      dialogue: `Bằng tài năng và sự bền bỉ hiếm có, hành trình ấy đã chạm tới đỉnh cao rực rỡ khiến cả một thời đại phải trân trọng nhắc tên. Nhưng không ai ngờ, cơn bão lớn nhất lại đang âm thầm kéo tới.`,
      action: `${mainChar.code} ở độ tuổi trưởng thành phong độ nhất, bước đi tự tin giữa không gian thành tựu; cuối cảnh ánh sáng chuyển dần sang sắc trầm báo hiệu biến cố`,
      endPose: `${mainChar.code} dừng bước ngoái nhìn bóng mây/bóng tối đổ dài bên hành lang`,
    },
    {
      phase: "Biến Cố Nghiệt Ngã & Thử Thách Sâu Nhất",
      eraStage: "Giai đoạn biến cố & phép thử số phận",
      setting: `Không gian trầm lắng dưới cơn mưa/ánh đèn đêm của "${topic}", tông màu tương phản lạnh–ấm khắc họa sức nặng thời cuộc`,
      dialogue: `Khi biến cố bất ngờ ập xuống lấy đi gần như tất cả những gì thuận lợi nhất, bạn thử nghĩ xem, một con người bình thường sẽ gục ngã hay tiếp tục đứng vững?`,
      action: `Không mô tả chung chung mà dựng lại cảnh hiện trường cụ thể: ${mainChar.code} lặng lẽ giữ chặt kỷ vật/công việc giữa căn phòng đơn sơ, biểu cảm kiềm nén đầy bản lĩnh, tuyệt đối không gào khóc cường điệu`,
      endPose: `${mainChar.code} đặt tay vững vàng lên bàn gỗ dưới ánh đèn ấm, ánh mắt kiên định`,
    },
    {
      phase: "Bản Lĩnh Kiên Định Giữa Giông Bão",
      eraStage: "Giai đoạn vượt nghịch cảnh",
      setting: `Không gian bình minh sau đêm dài tại "${topic}", sương sớm tan dần dưới luồng sáng tự nhiên ấm áp`,
      dialogue: `Không một lời than vãn, từng ngày trôi qua là từng bước lặng lẽ biến nỗi đau thành sức mạnh, giữ trọn phẩm giá và niềm tin đến tận phút cuối cùng.`,
      action: `${mainChar.code} bền bỉ tiếp tục hành trình với phong thái điềm nhiên, bước chân vững chãi xuyên qua khoảng sân sương sớm mở ra tầm nhìn rộng`,
      endPose: `${mainChar.code} bước tới tiền cảnh góc rộng nhìn ra chân trời hửng sáng`,
    },
    {
      phase: "Di Sản & Câu Kết Đắt Giá",
      eraStage: "Giai đoạn hậu thế & chiêm nghiệm",
      setting: `Toàn cảnh trang nghiêm, sâu lắng khép lại câu chuyện "${topic}" dưới ánh hoàng hôn vàng dịu giàu chất điện ảnh`,
      dialogue: `Bởi giá trị thật sự của một đời người chưa bao giờ nằm ở những tháng ngày êm ả, mà nằm ở phẩm giá kiên cường không gì lay chuyển được giữa giông bão. Câu chuyện về "${topic}" xứng đáng được nhiều người nhớ mãi.`,
      action: `Khung hình điện ảnh tổng kết đầy cảm xúc: ${mainChar.code} đứng trầm mặc giữa không gian mênh mang, máy kéo chậm mở rộng toàn cảnh để lại dư âm sâu sắc`,
      endPose: `Toàn cảnh cân đối, nhân vật ở điểm vàng khung hình với khoảng trống thoáng sạch cho phụ đề kết`,
    },
  ];

  const historyStages = [
    {
      phase: "Mở Đầu Nghịch Lý & Câu Hỏi Lịch Sử",
      eraStage: "Thời khắc mở màn cục diện",
      setting: `Hiện trường lịch sử mở đầu của "${topic}", kiến trúc, phục trang và khí quyển chuẩn xác theo thời đại`,
      dialogue: selectedHook.hookDialogueVi,
      action: `Mở hình trực diện từ giây 0.0s vào tình thế căng thẳng: ${mainChar.code} (${mainChar.charName}) đứng trước bản đồ / văn thư / hiện trường trung tâm của "${topic}", ánh sáng tạo chiều sâu nghiêm cẩn`,
      endPose: `${mainChar.code} đặt tay lên vật chứng trên án gỗ, ánh mắt hướng thẳng về phía trước ở trung cảnh`,
    },
    {
      phase: "Bối Cảnh Thời Cuộc & Hai Ngả Đường Thế Kẹt",
      eraStage: "Điều kiện thực tế & áp lực tứ phía",
      setting: `Không gian nghị sự / thực địa của "${topic}", chi tiết vật liệu gỗ, đồng, vải và giấy cổ chân thực không pha tạp đồ hiện đại`,
      dialogue: `Nhìn vào tương quan lực lượng và điều kiện ngặt nghèo lúc bấy giờ, tiến thêm một bước là đối mặt hiểm nguy, nhưng lùi lại một bước thì toàn bộ công sức sẽ tan thành mây khói.`,
      action: `Khắc họa rõ ràng điều kiện thực tế qua chi tiết nhìn thấy được: sổ sách, địa thế và thái độ căng thẳng của những người xung quanh khi ${mainChar.code} cân nhắc hai lựa chọn sinh tử`,
      endPose: `${mainChar.code} xoay người góc 3/4 hướng ra khung cửa nhìn toàn cảnh bên ngoài`,
    },
    {
      phase: "Quyết Định Táo Bạo Xoay Chuyển Ván Cờ",
      eraStage: "Hành động bước ngoặt",
      setting: `Khu vực trọng điểm ngoài thực địa / đại sảnh của "${topic}", ánh sáng xiên tạo khối điêu khắc mạnh mẽ`,
      dialogue: `Ngay tại thời khắc không ai ngờ tới nhất, một nước đi phá vỡ hoàn toàn lối mòn cũ đã được thực thi dứt khoát, đánh thẳng vào mắt xích then chốt của toàn bộ cục diện.`,
      action: `${mainChar.code} trực tiếp ra quyết định và hành động dứt khoát; chuyển động của tà áo, ánh đuốc/ánh nắng và đội hình phía xa tạo nhịp điệu lịch sử dồn dập nhưng rõ nét một tiêu điểm chính`,
      endPose: `${mainChar.code} đứng vững ở góc máy thấp (low-angle medium shot) nổi bật trên nền không gian rộng`,
    },
    {
      phase: "Hệ Quả Dây Chuyền & Cái Giá Thực Tế",
      eraStage: "Diễn biến & va chạm thực tế",
      setting: `Không gian chuyển tiếp khắc họa quy mô sự kiện "${topic}", sương khói nhẹ ở hậu cảnh nhưng chủ thể tiền cảnh sắc nét`,
      dialogue: `Mọi quyết sách lớn trong lịch sử đều đi kèm cái giá không hề nhỏ, khi từng mắt xích vận hành trên thực tế đã kéo theo hàng loạt biến chuyển vượt xa tính toán ban đầu.`,
      action: `Hình ảnh minh họa trực quan hệ quả nhân quả của quyết định vừa nêu: cảnh vật, con người và đạo cụ thời đại thay đổi rõ rệt theo mạch diễn biến của "${topic}"`,
      endPose: `Khung hình trung-rộng giữ chủ thể bên phải khung 1/3, hướng nhìn dẫn sang không gian kế tiếp`,
    },
    {
      phase: "Đỉnh Điểm Đối Đầu & Khép Lại Thế Cờ",
      eraStage: "Cao trào định đoạt",
      setting: `Toàn cảnh trung tâm cao trào của "${topic}" dưới ánh sáng tương phản giàu kịch tính điện ảnh`,
      dialogue: `Khi mảnh ghép cuối cùng vào đúng vị trí, cục diện tưởng chừng bất khả thi ở buổi ban đầu đã chính thức ngã ngũ theo cách thuyết phục nhất.`,
      action: `Khoảnh khắc định đoạt của "${topic}": ${mainChar.code} đứng giữa tâm điểm sự kiện với biểu cảm kiềm chế đầy uy lực, mọi chi tiết phục trang và đạo cụ thống nhất tuyệt đối với Cảnh 1`,
      endPose: `${mainChar.code} thu tay lại trong tư thế tĩnh tại, ánh sáng dịu dần chuyển sang hồi kết`,
    },
    {
      phase: "Giải Đáp Mở Đầu & Dư Âm Lịch Sử",
      eraStage: "Lời giải nhân quả & di sản",
      setting: `Không gian trầm mặc, khoáng đạt của "${topic}" lúc chiều tà, kết nối trọn vẹn với hình ảnh mở màn`,
      dialogue: `Nhìn lại toàn bộ chuỗi nhân quả ấy, ta mới hiểu vì sao lựa chọn năm xưa trong "${topic}" không phải phép màu ngẫu nhiên, mà là kết tinh của tầm nhìn và bản lĩnh giữa thời cuộc.`,
      action: `Giải đáp trọn vẹn câu hỏi mở đầu: máy quay kéo chậm mở ra toàn cảnh không gian lịch sử lắng đọng của "${topic}", khép lại hành trình bằng một khung hình uy nghiêm không lời hô hào sáo rỗng`,
      endPose: `Khung toàn cảnh (wide shot) cân đối, vùng 1/3 dưới thoáng sạch`,
    },
  ];

  const stageTemplates = track === "character_biography" ? bioStages : historyStages;
  const budget = computeRecommendedWordBudget(durSec, voiceSpeed);

  const rawCards = [];
  let prevEndState = "";

  for (let i = 0; i < count; i += 1) {
    let tplIdx;
    if (count === 1) {
      tplIdx = 0;
    } else if (i === 0) {
      tplIdx = 0;
    } else if (i === count - 1) {
      tplIdx = stageTemplates.length - 1;
    } else {
      const innerSpan = stageTemplates.length - 2;
      tplIdx = 1 + Math.min(innerSpan - 1, Math.floor(((i - 1) * innerSpan) / Math.max(1, count - 2)));
    }
    const tpl = stageTemplates[tplIdx];
    const speaker = effectiveChars[i % effectiveChars.length];
    const chosenBg = masterBgs.length > 0 ? masterBgs[i % masterBgs.length] : null;
    const bgLabel = chosenBg
      ? `${chosenBg.code || `BC${(i % masterBgs.length) + 1}`} (${chosenBg.bgName || chosenBg.name || "Bối cảnh khóa"}) — [${tpl.eraStage}] ${tpl.setting}`
      : `[${tpl.eraStage}] ${tpl.setting}`;

    let sceneDialogue =
      manuscriptSegments[i] !== undefined && manuscriptSegments[i] !== ""
        ? manuscriptSegments[i]
        : tpl.dialogue;

    // Calibrate default template dialogue cleanly to target duration budget when not using user's exact manuscript
    if (!manuscriptText) {
      const wCount = countSpokenWords(sceneDialogue);
      if (wCount > budget.maxWords + 2) {
        sceneDialogue = compressDialogueToWordBudget(sceneDialogue, budget.maxWords);
      }
    }

    const motion = computeStoryCameraMotionSpec(i, count, durSec, tpl.action);
    const continuityBridge =
      i === 0
        ? `Mở đầu từ 0.0s khớp ngay câu thoại đầu (${selectedHook.badgeVi}) -> Cuối cảnh dừng tại: ${tpl.endPose}`
        : `Mở đầu (0.0s) khớp 100% khung hình cuối SCENE ${i} (${prevEndState}) -> Cuối cảnh dừng tại: ${tpl.endPose}`;
    prevEndState = tpl.endPose;

    const midSec = Math.round(durSec / 2);
    const shortTitle = `${tpl.phase} (${i + 1}/${count})`;
    const promptLines = [
      `[${tpl.eraStage} · Khớp ngữ nghĩa lời thoại]: ${tpl.action}.`,
      `0-${midSec}s: Khung hình mở từ đúng mỏ neo mạch nối, ${speaker.code} (${speaker.charName}) giữ nguyên 100% gương mặt, độ tuổi giai đoạn và trang phục chuẩn thời kỳ; hành động trực quan khớp từng nhịp lời bình.`,
      `${midSec}-${durSec}s: ${motion.promptDirectiveEn}, ánh sáng và chất liệu bối cảnh đồng nhất, dừng đúng tư thế cuối cảnh để nối mượt sang phân cảnh tiếp theo.`,
      `[Visual Style Lock - ${visualStyleObj.id}]: ${visualStyleObj.promptSpecEn}`,
    ];

    rawCards.push({
      shortTitle,
      title: `SCENE ${i + 1}: ${shortTitle}`,
      characterLabel:
        effectiveChars.length > 1 && (i === 0 || i === count - 1)
          ? effectiveChars.map((c) => `${c.code} (${c.charName})`).join(", ")
          : `${speaker.code} (${speaker.charName})`,
      voice: speaker.voice,
      voiceLabel: `${speaker.voiceLabel} (${speaker.code} - ${speaker.charName})`,
      backgroundNote: bgLabel,
      dialogue: speaker.voice === "mute" ? "" : sceneDialogue,
      continuityBridge,
      prompt: promptLines.join("\n"),
      duration,
      aspectRatio,
    });
  }

  const aligned = auditAndAlignStoryScenes(rawCards, {
    cardDuration: duration,
    aspectRatio,
    voiceSpeed,
    visualStyle: visualStyleId,
    autoBalance: false,
  });

  const factTimeline = [
    {
      step: "1. Tuyến & Cấu trúc",
      detailVi: `${
        track === "character_biography" ? "Nhân Vật Đời Thực (Chữ T)" : "Lịch Sử & Sự Kiện Chiều Sâu"
      } · ${
        (STORY_STUDIO_STRUCTURES.find((s) => s.id === structureId) || STORY_STUDIO_STRUCTURES[0]).titleVi
      }`,
    },
    {
      step: "2. Mở đầu 3s & Khung 0.0s",
      detailVi: `${selectedHook.badgeVi} — Hình ảnh Cảnh 1 mở ngay từ 0.0s khớp câu đầu tiên.`,
    },
    {
      step: "3. Hệ mỹ thuật & Khóa niên đại",
      detailVi: `${visualStyleObj.icon} ${visualStyleObj.titleVi} — Không pha tạp đạo cụ sai thời kỳ, giữ vùng 1/3 dưới sạch cho phụ đề.`,
    },
    {
      step: "4. Nhịp đọc & Vận máy",
      detailVi: aligned.pacingReport.summaryVi,
    },
  ];

  return {
    track,
    structureId,
    hookType,
    visualStyle: visualStyleId,
    characterBible,
    cards: aligned.cards,
    hookCandidates,
    factTimeline,
    pacingReport: aligned.pacingReport,
    srtText: aligned.srtText,
    timelinePlan: aligned.timelinePlan,
  };
}

function enrichParsedCardsWithStoryStudio(cards = [], options = {}) {
  const visualStyleId = normalizeStoryVisualStyleId(options.visualStyle || "", "");
  const aligned = auditAndAlignStoryScenes(cards, {
    cardDuration: options.cardDuration || "10s",
    aspectRatio: options.aspectRatio || "16:9",
    voiceSpeed: options.voiceSpeed || 1.0,
    visualStyle: visualStyleId,
    autoBalance: true,
  });
  const hookCandidates = buildStoryOpeningHookCandidates({
    topic: options.topic || "",
    track: options.track || "historical_narrative",
    hookType: options.hookType || "auto_best",
    mainCharacterName: options.mainCharacterName || "",
  });
  return {
    cards: aligned.cards,
    hookCandidates,
    pacingReport: aligned.pacingReport,
    srtText: aligned.srtText,
    timelinePlan: aligned.timelinePlan,
  };
}

module.exports = {
  STORY_STUDIO_VISUAL_STYLES,
  STORY_STUDIO_TRACKS,
  STORY_STUDIO_STRUCTURES,
  STORY_STUDIO_HOOK_TYPES,
  getStoryStudioCatalog,
  normalizeStoryVisualStyleId,
  countSpokenWords,
  computeRecommendedWordBudget,
  computeStoryCameraMotionSpec,
  buildStoryOpeningHookCandidates,
  splitManuscriptBalancedAcrossScenes,
  auditAndAlignStoryScenes,
  buildStoryStudioDirectorPrompt,
  buildDeterministicStoryStudioStoryboard,
  enrichParsedCardsWithStoryStudio,
};
