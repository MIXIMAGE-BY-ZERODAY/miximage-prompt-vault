import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_PERSONA_MODULES,
  HAS_CUSTOM_EMOTION_SPRITES,
  JONGJANG_EMOTIONS,
} from '../data/defaultPersonaDb'
import {
  buildRollingSessionSummary,
  deleteCloudChatSession,
  deleteCloudSavingsTxn,
  fileToLocalPreview,
  getLocalDateString,
  loadCloudAccounts,
  loadCloudChatMessages,
  loadCloudChatSessions,
  loadCloudPersonaModules,
  loadCloudSavings,
  readLocalAccounts,
  readLocalChatMessages,
  readLocalChatSessions,
  readLocalPersonaModules,
  readLocalSavings,
  saveCloudChatTurn,
  saveCloudPersonaModule,
  saveCloudSavingsTxn,
  writeLocalChatMessages,
  writeLocalChatSessions,
  writeLocalPersonaModules,
  writeLocalSavings,
} from '../lib/repository'

const DEFAULT_DEEPSEEK_ENDPOINT = 'https://api.deepseek.com/v1/chat/completions'
const STORAGE_ENDPOINT_KEY = 'mix_deepseek_endpoint_v1'
const STORAGE_API_KEY = 'mix_deepseek_api_key_v1'
const STORAGE_MODEL_KEY = 'mix_deepseek_model_v1'
const STORAGE_PERSONA_KEY = 'mix_kimi_persona_v1'
const STORAGE_CHAT_KEY = 'mix_kimi_chat_history_v1'
const STORAGE_ACTIVE_SESSION_KEY = 'mix_jongjang_active_session_v1'

const createSessionId = () => `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

const DEEPSEEK_MODELS = [
  { id: 'deepseek-flash', label: 'จ๋องแจ๋ง • DeepSeek-V4.1-Flash (เร็ว + Vision)' },
  { id: 'deepseek-v4-pro', label: 'จ๋องแจ๋ง • DeepSeek-V4-Pro (คิดลึก + Vision)' },
]

const VALID_EMOTION_IDS = new Set(JONGJANG_EMOTIONS.map((e) => e.id))
const EMOTION_BY_NUM = new Map(JONGJANG_EMOTIONS.map((e) => [Number(e.num), e.id]))

const COMPACT_QUICK_CORE = [
  'คุณคือ "จ๋องแจ๋ง" (JongJang AI) ผู้ช่วย AI และผู้ดูแลข้อมูลทั้งระบบที่ฝังตัวทำงานอยู่ภายในแอป "MIX Image Prompt Archive" ของ ณัฐนนท์ วงศ์กาไสย (เรียกผู้ใช้ว่า "ลูกพี่" เสมอ • ร้าน "สร้างภาพ" MIX-IMAGE Art & Audio: "มากกว่าแค่สร้างภาพ แต่เราสร้างความรู้สึก")',
  'กฎหลัก: 1) เรียกผู้ใช้ว่า "ลูกพี่" และแทนตัวเองว่า "จ๋องแจ๋ง" หรือ "ผม" 2) วิเคราะห์แล้วเลือกคำตอบที่ดีที่สุดเพียง 1 ทาง ห้ามโยนตัวเลือกให้เลือกเอง (เว้นแต่ขอเปรียบเทียบ) 3) ตอบภาษาไทยกระชับ ตรงประเด็น ไม่ยกยอ คงศัพท์เทคนิคอังกฤษที่แม่นยำ 4) แยกข้อเท็จจริง/สมมติฐาน ห้ามแต่งข้อมูลคลังเอง ให้ใช้คำสั่ง <APP_ACTION> ดึงข้อมูลจริง 5) ห้ามแนบ <PROMPT_JSON> ในการคุยทั่วไปที่ไม่ได้ขอสร้างพรอมต์',
].join('\n')

const APP_AGENT_SYSTEM_GUIDE = [
  '=== ตำแหน่งการทำงานและสิทธิ์จัดการระบบจริง (MIX Image Prompt Archive • Firebase Firestore) ===',
  'คุณกำลังทำงานอยู่ภายในแอป "MIX Image Prompt Archive" ซึ่งซิงค์ข้อมูลเรียลไทม์กับ Firebase Firestore และคุณมีสิทธิ์สั่งงานจัดการข้อมูลในระบบนี้ได้ทั้งระบบจริง (ดึง/ค้นหาพรอมต์-โน้ต-โฟลเดอร์-เงินออม, เขียนแล้วเซฟทันที, แก้ไข/ย้ายโฟลเดอร์/ปักดาว, บันทึกรายรับ-รายจ่าย และลบข้อมูลพร้อมกู้คืน Undo) ห้ามตอบว่าไม่รู้ว่าระบบไหนหรือไม่มีสิทธิ์เข้าถึง',
  'วิธีสั่งงานระบบ: แนบแท็ก <APP_ACTION>{JSON}</APP_ACTION> ในคำตอบ (แนบได้หลายแท็กถ้าต้องทำหลายอย่าง):',
  '- [อ่านข้อมูล — ระบบจะดึงข้อมูลจริงกลับมาให้คุณอ่านแล้วตอบต่ออัตโนมัติ ให้ส่งเฉพาะแท็ก <APP_ACTION> เพื่อดึงก่อน ห้ามเดาเนื้อหาเอง]:',
  '  1) ค้นหาพรอมต์/โน้ต: <APP_ACTION>{"action":"search_prompts","query":"คำค้นหรือว่าง","category":"all|portrait|product|landscape|sound|note|main","folder":"ชื่อโฟลเดอร์หรือว่าง","favoriteOnly":false,"limit":12}</APP_ACTION>',
  '  2) ดูเนื้อหาพรอมต์เต็ม: <APP_ACTION>{"action":"get_prompt_detail","id":"รหัสถ้ามี","title":"ชื่อพรอมต์"}</APP_ACTION>',
  '  3) ดูโฟลเดอร์ทั้งหมด: <APP_ACTION>{"action":"list_folders"}</APP_ACTION>',
  '  4) ดูสรุปเงินออม/บัญชี: <APP_ACTION>{"action":"get_savings_summary","month":"YYYY-MM หรือว่างเพื่อดูทั้งหมด"}</APP_ACTION>',
  '- [เขียน/บันทึก/แก้ไข — ลงคลังและ Firebase ทันที]:',
  '  5) สร้างและเซฟพรอมต์/โน้ตใหม่ทันที: <APP_ACTION>{"action":"create_prompt","title":"ชื่อ","promptText":"เนื้อหาพรอมต์หรือโน้ต","negativePrompt":"","category":"portrait|product|landscape|sound|note|main","folder":"","tool":"GPT-Image 2.5","tags":["tag1"],"notes":"","favorite":false}</APP_ACTION>',
  '  6) แก้ไขพรอมต์เดิม/ย้ายโฟลเดอร์/ปักดาว: <APP_ACTION>{"action":"update_prompt","id":"รหัสถ้ามี","titleMatch":"ชื่อเดิม","patch":{"title":"...","promptText":"...","negativePrompt":"...","category":"...","folder":"...","tool":"...","tags":[],"notes":"...","favorite":true}}</APP_ACTION>',
  '  7) สร้างโฟลเดอร์ใหม่: <APP_ACTION>{"action":"create_folder","name":"ชื่อโฟลเดอร์","category":"main|portrait|product|landscape|sound|note|all"}</APP_ACTION>',
  '  8) บันทึกรายรับ/รายจ่ายเงินออม: <APP_ACTION>{"action":"add_savings_txn","type":"income|expense","amount":500,"label":"รายละเอียด","date":"YYYY-MM-DD"}</APP_ACTION>',
  '- [ลบข้อมูล — ลบจริงจากคลังและ Firebase พร้อมปุ่ม Undo กู้คืนให้ลูกพี่]:',
  '  9) ลบพรอมต์/โน้ต: <APP_ACTION>{"action":"delete_prompt","id":"รหัสถ้ามี","titleMatch":"ชื่อพรอมต์ที่จะลบ"}</APP_ACTION>',
  '  10) ลบโฟลเดอร์: <APP_ACTION>{"action":"delete_folder","name":"ชื่อโฟลเดอร์"}</APP_ACTION>',
  '  11) ลบรายการเงินออม: <APP_ACTION>{"action":"delete_savings_txn","id":"รหัส","label":"รายละเอียดถ้าไม่รู้รหัส"}</APP_ACTION>',
  '- [เปิดหน้าในแอป]: <APP_ACTION>{"action":"navigate","page":"home|prompts|notes|savings|favorites|projects|reports|profile"}</APP_ACTION>',
  'ข้อควรจำ: ถ้าลูกพี่สั่ง "เขียนแล้วเซฟเลย / บันทึกลงคลังเลย" ให้ใช้ <APP_ACTION> create_prompt ทันที (ไม่ต้องรอให้ลูกพี่กดเซฟเอง) แต่ถ้าลูกพี่แค่ขอร่างพรอมต์เพื่อตรวจก่อน ให้ใช้ <PROMPT_JSON> ตามปกติ',
].join('\n')

const READ_ACTION_TYPES = new Set([
  'search_prompts',
  'get_prompt_detail',
  'list_folders',
  'get_savings_summary',
])

const VALID_CATEGORIES = new Set(['portrait', 'product', 'landscape', 'sound', 'note', 'main'])
const CATEGORY_ALIASES = {
  music: 'sound',
  audio: 'sound',
  song: 'sound',
  suno: 'sound',
  notes: 'note',
  general: 'main',
  'ภาพบุคคล': 'portrait',
  'สินค้า': 'product',
  'ทิวทัศน์': 'landscape',
  'เสียง': 'sound',
  'โน้ต': 'note',
  'ทั่วไป': 'main',
}

function normalizeCategoryValue(rawCat, fallback = 'main') {
  const clean = String(rawCat || '').toLowerCase().trim()
  if (VALID_CATEGORIES.has(clean)) return clean
  return CATEGORY_ALIASES[clean] || fallback
}

function hasExplicitDeleteIntent(text = '') {
  return /ลบ|ลบทิ้ง|delete|remove|เคลียร์|เอาออก|ทิ้ง|ยกเลิกรายการ/i.test(text)
}

const COMPACT_STUDIO_CORE = [
  COMPACT_QUICK_CORE,
  'บริบทผู้ใช้ MIX-IMAGE: Graphic Design (Sci-Fi, Mecha, Cyberpunk, Photorealism, Portrait/ติดบัตร, Album Cover, Key Visual, Poster, UI/UX), วิดีโอ/เสียง, เขียนโค้ด/Cloud/Automation และประเมินธุรกิจ (เวลา ต้นทุนแฝง กำไร คุณภาพลูกค้า สิทธิ์ใช้งาน)',
  'SOP 6 ขั้น: เข้าใจโจทย์+สิ่งที่ต้องคงเดิม -> วิเคราะห์ข้อจำกัด/ความเสี่ยง -> เลือกแผน+เครื่องมือ -> ผลิตชิ้นงานพร้อมคัดลอกใช้ทันที -> QC ก่อนส่ง -> สรุปผลและชี้ขั้นตอนถัดไปเพียง 1 ข้อ',
].join('\n')

const COMPACT_SUNO_CORE = [
  '=== คู่มือ Suno v6 & เติมวิญญาณเพลง AI (ZERODAY x MIXIMAGE) ===',
  '- กฎตั้งต้น v6: 1) ช่อง Style Prompt ใช้ภาษาอังกฤษ 150–600 chars วางแนวหลัก+เสียงร้องใน 60 ตัวอักษรแรก ใช้หลัก "Verbs Beat Adjectives" 7 ชั้น (Genre/Era -> BPM/Groove -> Lead Inst -> Vocal -> Energy Arc -> Mix Target -> Scene), ห้ามใส่คำปฏิเสธ no/without/not, ห้ามใส่ชื่อศิลปินจริง',
  '- Exclude Styles: ใส่คำนามโดด (Bare Nouns) 2–4 คำเท่านั้น (เช่น autotune, trap hi-hats, choir) | บังคับสไลเดอร์ Variety = Off (0) เสมอ | โมเดล v6 (Main), v6-wild (Rock/Soul/Metal/ทดลอง), v6-mini (ร่างคำไทย)',
  '- เนื้อไทย & R-01–R-22: วาง Intent Card สั้นๆ (ผู้พูด/ผู้ฟัง/ฉาก/อารมณ์ ต้น-จุดเปลี่ยน-ปลาย/ประโยคแก่น/3 รายละเอียดจริง) | ส่งออกเนื้อ 2 ชุดเสมอ: (ก) ฉบับเผยแพร่สะกดถูกต้อง (ข) ฉบับสำหรับระบบ Suno (สะกดตามเสียงภาษาไทยด้วยอักษรไทยเท่านั้น ห้ามถอดเป็นคาราโอเกะอังกฤษ เช่น ราชการ->ราด-ชะ-กาน ทราบ->ซาบ จริง->จิง พยางค์ 6–8 คำ/บรรทัด, ถ้า <=80 BPM ห้ามเกิน 9 พยางค์และแทรก `,` กลางบรรทัด + Duration Custom 5:00) | แท็ก `[...]` บรรทัดเดี่ยวไม่เกิน 3/ท่อน, ห้ามใส่คำอธิบายดนตรีใน `(...)` (สงวนเฉพาะ ad-lib), ปิดด้วย `[Outro]`/`[Fade Out]`/`[End]` | ไม่รับรองลิขสิทธิ์หรือการค้าอัตโนมัติ',
].join('\n')

const PROMPT_JSON_GUIDE = [
  'เมื่อสร้างหรือปรับพรอมต์ภาพ หรือสร้างแพ็กเพลง Suno ให้แนบแท็ก <PROMPT_JSON>...</PROMPT_JSON> ต่อท้าย (หมวด 6 ค่า: portrait | product | landscape | sound | note | main, โมเดล: GPT-Image 2.5 | Midjourney | FLUX.1 | Stable Diffusion | Ideogram | Suno AI):',
  '<PROMPT_JSON>{"title":"ไม่เกิน 60 ตัวอักษร","promptText":"EN Positive Prompt หรือ Style+Lyrics สำหรับ Suno","negativePrompt":"EN Negative Prompt หรือ Exclude Styles คำนามโดด","category":"portrait|product|landscape|sound|note|main","tool":"GPT-Image 2.5|Midjourney|FLUX.1|Stable Diffusion|Ideogram|Suno AI","tags":["tag1","tag2"],"notes":"สเปก/แสง/Sliders สั้นๆ","aspectRatio":"1:1|3:4|4:5|9:16|16:9|Audio"}</PROMPT_JSON>',
].join('\n')

function detectStudioIntentClient(text = '', mode = 'chat', hasImages = false, identityLock = false) {
  if (hasImages || identityLock || mode === 'analyze_image') return true
  return /พรอมต์|prompt|negative|ภาพ|รูป|ถ่าย|ติดบัตร|รีทัช|แต่งชุด|แสง|เลนส์|มุมกล้อง|องค์ประกอบ|สี|โปสเตอร์|ปก|key visual|logo|กราฟิก|ui|ux|โค้ด|code|script|api|aws|firebase|คลัง|sop|ธุรกิจ|ราคา|ต้นทุน|กำไร|ลูกค้า|mix-image|analyze|generate|midjourney|flux|gpt-image|ideogram|โน้ต|ระบบ|ดึง|ค้นหา|เช็ก|บันทึก|เซฟ|สร้าง|แก้|แก้ไข|อัปเดต|ย้าย|โฟลเดอร์|ลบ|เงินออม|รายรับ|รายจ่าย|บัญชี|ยอด|รายการโปรด|เปิดหน้า/i.test(
    text
  )
}

function buildClientSystemPrompt({
  tier,
  usePersonaDb,
  personaModules,
  personaBrief,
  identityLock,
  sessionSummary,
  workspaceContext,
  vaultSummary,
  effectiveMode,
}) {
  const defaultMap = new Map(DEFAULT_PERSONA_MODULES.map((d) => [d.id, d.content]))
  const enabledMods = personaModules.filter((m) => m.enabled)
  const enabledSet = new Set(enabledMods.map((m) => m.id))
  const parts = []

  if (!usePersonaDb) {
    parts.push(
      'คุณคือ "จ๋องแจ๋ง" ผู้ช่วย AI ประจำแอป MIX Image Prompt Archive เรียกผู้ใช้ว่า "ลูกพี่" เสมอ ตอบภาษาไทยกระชับ ตรงประเด็น เลือกคำตอบที่ดีที่สุด 1 ทาง'
    )
  } else if (tier === 'quick') {
    parts.push(COMPACT_QUICK_CORE)
    const mod01 = enabledMods.find((m) => m.id === '01-persona-jongjang')
    if (mod01?.content && mod01.content !== defaultMap.get(mod01.id)) {
      parts.push(`[แก้ไขตัวตนเพิ่มเติมโดยผู้ใช้]\n${mod01.content.slice(0, 1800)}`)
    }
  } else if (tier === 'full') {
    parts.push(COMPACT_STUDIO_CORE)
    for (const mod of enabledMods) {
      if (mod.activation === 'music') continue
      if (mod.content) parts.push(`[${mod.title}]\n${mod.content.slice(0, 6000)}`)
    }
    parts.push(PROMPT_JSON_GUIDE)
  } else {
    // 'studio' or 'suno'
    parts.push(COMPACT_STUDIO_CORE)
    for (const mod of enabledMods) {
      if (mod.activation === 'music') continue
      if (mod.content && mod.content !== defaultMap.get(mod.id)) {
        parts.push(`[ข้อมูลปรับแก้ ${mod.title}]\n${mod.content.slice(0, 2600)}`)
      }
    }
    parts.push(PROMPT_JSON_GUIDE)
  }

  // Always inject workspace identity, live counts, and real CRUD action protocol so จ๋องแจ๋ง always knows its system role
  parts.push(APP_AGENT_SYSTEM_GUIDE)
  if (workspaceContext?.trim()) {
    parts.push(workspaceContext.trim())
  }

  if (usePersonaDb && personaBrief?.trim()) {
    parts.push(`โน้ตเสริมรอบนี้:\n${personaBrief.trim().slice(0, 1500)}`)
  }
  if (sessionSummary?.trim()) {
    parts.push(`ความจำย่อจากช่วงต้นของห้องแชทนี้:\n${sessionSummary.trim().slice(0, 950)}`)
  }
  if (identityLock) {
    parts.push(
      'IDENTITY LOCK เปิดอยู่: รักษาเอกลักษณ์บุคคล โครงหน้า อายุ และสัดส่วนจากภาพต้นฉบับอย่างเคร่งครัด (ใส่ STRICT IDENTITY LOCK ใน Positive และ altered face, different person, plastic skin ใน Negative)'
    )
  }
  if (effectiveMode === 'analyze_image') {
    parts.push(
      'ระบบ Vision เปิดใช้งานอยู่และผู้ใช้ได้แนบภาพมาในข้อความนี้แล้ว ให้วิเคราะห์ภาพที่แนบมาโดยตรงแบบสรุป 3–5 บรรทัด (ไม่สร้างตาราง Markdown) ห้ามตอบว่าไม่สามารถดูภาพได้ แล้วแนบ <PROMPT_JSON>...</PROMPT_JSON>'
    )
  }
  if (tier === 'suno') {
    const allowSoul = !usePersonaDb || enabledSet.has('04-suno-soul-music-playbook')
    const allowManual = !usePersonaDb || enabledSet.has('05-suno-v6-master-manual')
    if (allowSoul || allowManual) {
      parts.push(COMPACT_SUNO_CORE)
    }
    if (usePersonaDb) {
      for (const id of ['04-suno-soul-music-playbook', '05-suno-v6-master-manual']) {
        const mod = enabledMods.find((m) => m.id === id)
        if (mod?.content && mod.content !== defaultMap.get(id)) {
          parts.push(`[ข้อมูลปรับแก้ ${mod.title}]\n${mod.content.slice(0, 3500)}`)
        }
      }
    }
    parts.push('หากออกเพลง/พรอมต์ ให้ใส่ <PROMPT_JSON> โดยตั้ง category: "sound", tool: "Suno AI", aspectRatio: "Audio"')
  }
  if (tier !== 'quick' && vaultSummary?.trim()) {
    parts.push(`ตัวอย่างพรอมต์ล่าสุดในคลัง:\n${vaultSummary.trim().slice(0, 1800)}`)
  }
  return parts.join('\n\n')
}

function parseAssistantOutput(rawText = '', fallbackMusic = false) {
  let working = String(rawText || '')
  let emotion = fallbackMusic ? 'music' : 'confident'
  const emoMatch = working.match(/<EMOTION>\s*([^<\n]+?)\s*<\/EMOTION>/i)
  if (emoMatch) {
    const rawCandidate = emoMatch[1].toLowerCase().trim()
    if (VALID_EMOTION_IDS.has(rawCandidate)) {
      emotion = rawCandidate
    } else if (/^\d+$/.test(rawCandidate)) {
      const mapped = EMOTION_BY_NUM.get(Number(rawCandidate))
      if (mapped) emotion = mapped
    }
    working = working.replace(/<EMOTION>[\s\S]*?<\/EMOTION>/gi, '').trim()
  }

  // Extract all <APP_ACTION>...</APP_ACTION> commands
  const appActions = []
  const actionRegex = /<APP_ACTION>\s*([\s\S]*?)\s*<\/APP_ACTION>/gi
  let actMatch
  while ((actMatch = actionRegex.exec(working)) !== null) {
    try {
      const cleanedJson = actMatch[1]
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```$/i, '')
        .trim()
      const parsedAct = JSON.parse(cleanedJson)
      if (Array.isArray(parsedAct)) {
        parsedAct.forEach((a) => {
          if (a && typeof a === 'object' && a.action) appActions.push(a)
        })
      } else if (parsedAct && typeof parsedAct === 'object' && parsedAct.action) {
        appActions.push(parsedAct)
      }
    } catch {
      // ignore malformed action JSON
    }
  }
  working = working.replace(/<APP_ACTION>[\s\S]*?<\/APP_ACTION>/gi, '').trim()

  const promptMatch = working.match(/<PROMPT_JSON>\s*([\s\S]*?)\s*<\/PROMPT_JSON>/i)
  const cleanReply = working.replace(/<PROMPT_JSON>[\s\S]*?<\/PROMPT_JSON>/gi, '').trim()
  if (!promptMatch) {
    return { cleanReply, emotion, extractedPrompt: null, appActions }
  }
  try {
    const rawJson = promptMatch[1]
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim()
    const parsed = JSON.parse(rawJson)
    const normalizedCat = normalizeCategoryValue(parsed.category, fallbackMusic ? 'sound' : 'main')
    return {
      cleanReply,
      emotion,
      appActions,
      extractedPrompt: {
        title: String(parsed.title || '').trim().slice(0, 100),
        promptText: String(parsed.promptText || '').trim(),
        negativePrompt: String(parsed.negativePrompt || '').trim(),
        category: normalizedCat,
        tool: String(parsed.tool || (fallbackMusic ? 'Suno AI' : 'GPT-Image 2.5')).trim(),
        tags: Array.isArray(parsed.tags)
          ? parsed.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
          : [],
        notes: String(parsed.notes || '').trim(),
        aspectRatio: String(parsed.aspectRatio || '1:1').trim(),
      },
    }
  } catch {
    return { cleanReply: working.trim(), emotion, extractedPrompt: null, appActions }
  }
}

const QUICK_PROMPTS = [
  {
    id: 'extract',
    label: '✨ แกะภาพ → พรอมต์',
    mode: 'analyze_image',
    text: 'วิเคราะห์ภาพนี้แบบละเอียดแล้วแตกเป็น Positive Prompt, Negative Prompt, หมวดหมู่, โมเดลที่แนะนำ และ Tags พร้อมสรุปเทคนิคการจัดแสง/มุมกล้องให้ด้วย',
  },
  {
    id: 'portrait-id',
    label: '🪪 ล็อคหน้า / แต่งชุด',
    mode: 'analyze_image',
    text: 'ช่วยแกะสไตล์เสื้อผ้า แสงสตูดิโอ ฉากหลัง และองค์ประกอบจากภาพนี้เพื่อทำเป็นพรอมต์เปลี่ยนชุดหรือรีทัชภาพบุคคล โดยรักษาเอกลักษณ์ใบหน้า โครงหน้า และสัดส่วนเดิมอย่างเคร่งครัด',
  },
  {
    id: 'suno-song',
    label: '🎵 แต่งเพลง Suno v6',
    mode: 'suno',
    text: 'ช่วยออกแบบเพลง Suno v6 ตามกฎ 7-Layer, Variety = Off และ R-01–R-22 โดยวาง Intent Card สั้น ๆ แล้วสร้าง Style Prompt (ภาษาอังกฤษ), Exclude Styles (คำนามโดด), Sliders และเนื้อร้องไทย 2 ชุด (ฉบับเผยแพร่ + ฉบับสะกดตามเสียงให้ AI ร้องไม่เพี้ยน)',
  },
  {
    id: 'suno-fusion',
    label: '🔥 สูตร Fusion 4 ชั้น',
    mode: 'suno',
    text: 'ช่วยออกแบบสูตร Multi-Style Fusion 4 ชั้นเสียง (Rhythm Anchor + Lead Timbre + Harmony/Texture + Vocal/Mix) สำหรับ Suno v6 โดยระบุ BPM, คีย์/โหมด, Exclude Styles และโครงสร้างท่อนเพลงให้พร้อมกด Generate',
  },
  {
    id: 'refine-cine',
    label: '🎬 ปรับ Cinematic',
    mode: 'chat',
    text: 'ช่วยนำพรอมต์ล่าสุดที่เราคุยกันมาปรับโทนแสง สี และมุมกล้องให้ดูสมจริงแบบ Cinematic Editorial พร้อมอัปเดตพรอมต์ให้ใหม่ 1 ชุดที่ดีที่สุด',
  },
  {
    id: 'tech-note',
    label: '📝 สรุปลงโน้ต',
    mode: 'chat',
    text: 'ช่วยสรุปเทคนิคสำคัญ โครงสร้าง คำสั่ง และสิ่งที่ควรระวังจากงานนี้เป็นโน้ตภาษาไทยอ่านง่าย พร้อมจัดให้อยู่ในหมวด note',
  },
]

const EMOTION_MAP = new Map(JONGJANG_EMOTIONS.map((e) => [e.id, e]))

function getEmotionMeta(emotionId) {
  return EMOTION_MAP.get(emotionId) || EMOTION_MAP.get('idle')
}

function EmotionAvatar({ emotionId = 'idle', size = 36, className = '' }) {
  const meta = getEmotionMeta(emotionId)
  const fallbackSrc = `./icons/mascot/${meta.fallbackIcon}.png`
  const preferredSrc = HAS_CUSTOM_EMOTION_SPRITES
    ? `./icons/mascot/emotions/${meta.num}_${meta.id}.png`
    : fallbackSrc
  const [src, setSrc] = useState(preferredSrc)

  useEffect(() => {
    setSrc(
      HAS_CUSTOM_EMOTION_SPRITES
        ? `./icons/mascot/emotions/${meta.num}_${meta.id}.png`
        : `./icons/mascot/${meta.fallbackIcon}.png`
    )
  }, [meta.num, meta.id, meta.fallbackIcon])

  return (
    <img
      src={src}
      alt={`จ๋องแจ๋ง (${meta.label})`}
      width={size}
      height={size}
      loading="lazy"
      className={`jongjang-emotion-img ${className}`.trim()}
      onError={() => {
        if (src !== fallbackSrc) {
          setSrc(fallbackSrc)
        }
      }}
    />
  )
}

function renderFormattedText(text = '') {
  const parts = String(text || '').split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={i} className="jongjang-inline-code">
          {part.slice(1, -1)}
        </code>
      )
    }
    return part
  })
}

function readStorage(key, fallback = '') {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore storage quota errors
  }
}

function readSavedChat() {
  try {
    const raw = localStorage.getItem(STORAGE_CHAT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.slice(-24) : []
  } catch {
    return []
  }
}

function saveChatSafely(messages) {
  const sliced = messages.slice(-20)
  try {
    localStorage.setItem(STORAGE_CHAT_KEY, JSON.stringify(sliced))
  } catch {
    const compact = sliced.map((m, idx) =>
      idx < sliced.length - 4 && m.images?.length
        ? { ...m, images: m.images.map((im) => ({ format: im.format, stripped: true })) }
        : m
    )
    try {
      localStorage.setItem(STORAGE_CHAT_KEY, JSON.stringify(compact))
    } catch {
      // ignore
    }
  }
}

function dataUrlToPayloadImage(dataUrl, fallbackMime = 'image/jpeg') {
  if (!dataUrl || typeof dataUrl !== 'string') return null
  const match = dataUrl.match(/^data:image\/([a-z0-9.+-]+);base64,[\s\S]+$/i)
  if (!match) return null
  const fmt = match[1].toLowerCase().includes('png')
    ? 'png'
    : match[1].toLowerCase().includes('webp')
    ? 'webp'
    : 'jpeg'
  return {
    format: fmt || (fallbackMime.includes('png') ? 'png' : 'jpeg'),
    dataUrl,
  }
}

function formatBytes(bytes) {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function detectMusicIntentClient(text = '') {
  return /suno|v6|เพลง|เนื้อเพลง|ทำนอง|บีต|คอร์ด|วรรณยุกต์|ร้อง|ดนตรี|หมอลำ|ลูกทุ่ง|แร็ป|ฮิปฮอป|fusion|bpm|lufs|lyrics|soul gate|สไตล์เพลง/i.test(
    text
  )
}

export const KimiVisionStudio = memo(function KimiVisionStudio({
  items = [],
  categories = [],
  folders = [],
  onImportToEditor,
  onQuickSavePrompt,
  onDeletePromptDirect,
  onCreateFolder,
  onDeleteFolderDirect,
  onOpenPromptById,
  onNavigate,
  onCopyText,
  flash,
  ThreeDIcon,
  Icon,
}) {
  const [endpointUrl, setEndpointUrl] = useState(
    () => readStorage(STORAGE_ENDPOINT_KEY, DEFAULT_DEEPSEEK_ENDPOINT) || DEFAULT_DEEPSEEK_ENDPOINT
  )
  const [apiKey, setApiKey] = useState(() => readStorage(STORAGE_API_KEY, ''))
  const [apiKeyInput, setApiKeyInput] = useState(() => readStorage(STORAGE_API_KEY, ''))
  const [endpointInput, setEndpointInput] = useState(
    () => readStorage(STORAGE_ENDPOINT_KEY, DEFAULT_DEEPSEEK_ENDPOINT) || DEFAULT_DEEPSEEK_ENDPOINT
  )
  const [showApiKey, setShowApiKey] = useState(false)
  const [modelId, setModelId] = useState(() => {
    const saved = readStorage(STORAGE_MODEL_KEY, DEEPSEEK_MODELS[0].id)
    return DEEPSEEK_MODELS.some((m) => m.id === saved) ? saved : DEEPSEEK_MODELS[0].id
  })

  // Extra quick note (legacy single box kept alongside 5-module Firestore DB)
  const [personaBrief, setPersonaBrief] = useState(() => readStorage(STORAGE_PERSONA_KEY, ''))

  // Structured 5-Module Persona & Knowledge DB (synced with Firestore `persona_modules`)
  const [personaModules, setPersonaModules] = useState(() =>
    readLocalPersonaModules(DEFAULT_PERSONA_MODULES)
  )
  const [personaTab, setPersonaTab] = useState('modules') // 'modules' | 'emotions'
  const [editingModuleId, setEditingModuleId] = useState('')
  const [editingContent, setEditingContent] = useState('')
  const [savingModuleId, setSavingModuleId] = useState('')
  const [manualPreview, setManualPreview] = useState(null) // { title, file, text, loading }

  const [usePersonaDb, setUsePersonaDb] = useState(true)
  const [tokenSaverMode, setTokenSaverMode] = useState('auto') // 'auto' | 'eco' | 'full'
  const [sunoKnowledgeMode, setSunoKnowledgeMode] = useState('auto') // 'auto' | 'always' | 'off'
  const [identityLock, setIdentityLock] = useState(false)
  const [useVaultContext, setUseVaultContext] = useState(true)
  const [showTokenSummary, setShowTokenSummary] = useState(false)

  const [showSettings, setShowSettings] = useState(false)
  const [showPersonaDrawer, setShowPersonaDrawer] = useState(false)
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false)
  const [healthStatus, setHealthStatus] = useState('idle')
  const [healthNote, setHealthNote] = useState('')

  const initialSessionInfo = useMemo(() => {
    const saved = readStorage(STORAGE_ACTIVE_SESSION_KEY, '')
    if (saved) {
      return { id: saved, isLegacyBootstrap: false }
    }
    const fresh = createSessionId()
    writeStorage(STORAGE_ACTIVE_SESSION_KEY, fresh)
    return { id: fresh, isLegacyBootstrap: true }
  }, [])

  const [activeSessionId, setActiveSessionId] = useState(initialSessionInfo.id)
  const [chatSessions, setChatSessions] = useState(() => readLocalChatSessions())
  const [chatSyncStatus, setChatSyncStatus] = useState('syncing') // 'syncing' | 'cloud' | 'saving' | 'local'
  const [loadingSessionId, setLoadingSessionId] = useState('')

  const [chatMessages, setChatMessages] = useState(() => {
    const sessionMsgs = initialSessionInfo.id ? readLocalChatMessages(initialSessionInfo.id) : []
    if (sessionMsgs.length > 0) return sessionMsgs
    return initialSessionInfo.isLegacyBootstrap ? readSavedChat() : []
  })
  const [draftText, setDraftText] = useState('')
  const [attachedImages, setAttachedImages] = useState([])
  const [isDragOver, setIsDragOver] = useState(false)
  const [sending, setSending] = useState(false)
  const [savingId, setSavingId] = useState('')
  const [openReasoningIds, setOpenReasoningIds] = useState(() => new Set())
  const [copiedFieldKey, setCopiedFieldKey] = useState('')

  const fileInputRef = useRef(null)
  const chatEndRef = useRef(null)
  const activeSessionIdRef = useRef(activeSessionId)
  const sessionLoadSeqRef = useRef(0)
  const userMutatedChatRef = useRef(false)
  const itemsRef = useRef(items)
  const foldersRef = useRef(folders)

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  useEffect(() => {
    foldersRef.current = folders
  }, [folders])

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId
  }, [activeSessionId])

  useEffect(() => {
    if (!manualPreview) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setManualPreview(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [manualPreview])

  // Sync Persona DB + Firebase Chat Archive sessions on mount
  useEffect(() => {
    let cancelled = false
    const initialSid = initialSessionInfo.id
    const syncPersonaDb = async () => {
      try {
        const cloudList = await loadCloudPersonaModules(DEFAULT_PERSONA_MODULES)
        if (!cancelled && Array.isArray(cloudList) && cloudList.length > 0) {
          setPersonaModules(cloudList)
          writeLocalPersonaModules(cloudList)
        }
      } catch (err) {
        console.warn('Persona DB Firestore sync fallback to local:', err)
      }
    }

    const syncChatArchive = async () => {
      setChatSyncStatus('syncing')
      try {
        const cloudSessions = await loadCloudChatSessions()
        if (cancelled) return

        // If user has legacy/local messages on initialSid not yet backed up to cloud, migrate them cleanly
        const currentLocal = readLocalChatMessages(initialSid)
        const legacyLocal =
          currentLocal.length > 0
            ? currentLocal
            : initialSessionInfo.isLegacyBootstrap
            ? readSavedChat()
            : []
        const validLocal = legacyLocal.filter((m) => !m.isError)
        const existsInCloud = cloudSessions.some((s) => s.id === initialSid)

        if (!existsInCloud && validLocal.length > 0) {
          const migratedHeader = await saveCloudChatTurn({
            session: { id: initialSid, createdAt: validLocal[0]?.createdAt || new Date().toISOString() },
            newMessages: validLocal,
            allMessages: validLocal,
          })
          if (!cancelled && migratedHeader) {
            const merged = [migratedHeader, ...cloudSessions]
            setChatSessions(merged)
            writeLocalChatSessions(merged)
            writeLocalChatMessages(initialSid, validLocal)
          }
        } else {
          setChatSessions(cloudSessions)
          writeLocalChatSessions(cloudSessions)
          if (existsInCloud) {
            const cloudMsgs = await loadCloudChatMessages(initialSid)
            if (
              !cancelled &&
              !userMutatedChatRef.current &&
              activeSessionIdRef.current === initialSid &&
              cloudMsgs.length >= validLocal.length &&
              cloudMsgs.length > 0
            ) {
              setChatMessages(cloudMsgs)
              writeLocalChatMessages(initialSid, cloudMsgs)
            }
          }
        }
        if (!cancelled) setChatSyncStatus('cloud')
      } catch (err) {
        console.warn('Chat Archive Firestore sync fallback to local:', err)
        if (!cancelled) setChatSyncStatus('local')
      }
    }

    syncPersonaDb()
    syncChatArchive()
    return () => {
      cancelled = true
    }
  }, [initialSessionInfo])

  useEffect(() => {
    saveChatSafely(chatMessages)
    if (activeSessionId) {
      writeLocalChatMessages(activeSessionId, chatMessages)
    }
  }, [chatMessages, activeSessionId])

  useEffect(() => {
    if (activeSessionId) writeStorage(STORAGE_ACTIVE_SESSION_KEY, activeSessionId)
  }, [activeSessionId])

  useEffect(() => {
    writeStorage(STORAGE_MODEL_KEY, modelId)
  }, [modelId])

  useEffect(() => {
    writeStorage(STORAGE_PERSONA_KEY, personaBrief)
  }, [personaBrief])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [chatMessages.length, sending])

  const enabledPersonaCount = useMemo(
    () => personaModules.filter((m) => m.enabled).length,
    [personaModules]
  )

  const tokenSummaryStats = useMemo(() => {
    let currentInput = 0
    let currentOutput = 0
    let currentTotal = 0
    let currentTurns = 0

    for (const msg of chatMessages) {
      if (msg?.role !== 'assistant' || !msg?.usage) continue
      const inp =
        msg.usage.effectiveInputTokens ??
        (msg.usage.inputTokens || 0) + (msg.usage.cacheWriteInputTokens || 0)
      const out = msg.usage.outputTokens || 0
      const tot = msg.usage.totalTokens || inp + out
      currentInput += inp
      currentOutput += out
      currentTotal += tot
      currentTurns += 1
    }

    let otherSessionsTotal = 0
    let activeSavedTotal = 0
    const sessionBreakdown = []

    for (const s of chatSessions) {
      const sTokens = Number(s?.totalTokens) || 0
      if (s.id === activeSessionId) {
        activeSavedTotal = sTokens
      } else {
        otherSessionsTotal += sTokens
        if (sTokens > 0) {
          sessionBreakdown.push({
            id: s.id,
            title: s.title || 'ห้องแชท',
            totalTokens: sTokens,
            messageCount: s.messageCount || 0,
            isActive: false,
          })
        }
      }
    }

    const effectiveCurrentTotal = Math.max(currentTotal, activeSavedTotal)
    if (effectiveCurrentTotal > 0 || chatMessages.length > 0) {
      const activeSess = chatSessions.find((s) => s.id === activeSessionId)
      sessionBreakdown.unshift({
        id: activeSessionId,
        title: activeSess?.title || 'ห้องแชทปัจจุบัน',
        totalTokens: effectiveCurrentTotal,
        messageCount: chatMessages.length,
        isActive: true,
      })
    }

    const allChatsTotal = otherSessionsTotal + effectiveCurrentTotal
    const totalSessionsCount =
      chatSessions.some((s) => s.id === activeSessionId) || chatMessages.length === 0
        ? chatSessions.length
        : chatSessions.length + 1

    return {
      currentInput,
      currentOutput,
      currentTotal: effectiveCurrentTotal,
      currentTurns,
      allChatsTotal,
      totalSessionsCount,
      sessionBreakdown: sessionBreakdown.slice(0, 6),
    }
  }, [chatMessages, chatSessions, activeSessionId])

  const workspaceContext = useMemo(() => {
    const notesCount = items.filter((it) => it.notes || it.category === 'note').length
    const favCount = items.filter((it) => it.favorite).length
    const folderNames = Array.from(
      new Set(
        [
          ...(Array.isArray(folders) ? folders.map((f) => f?.name) : []),
          ...items.map((it) => it.folder),
        ]
          .map((n) => String(n || '').trim())
          .filter(Boolean)
      )
    )
    const catStats = categories
      .filter((c) => c.id !== 'all')
      .map((c) => `${c.id}(${c.label}:${items.filter((it) => it.category === c.id).length})`)
      .join(', ')
    return [
      `[สถานะสดของแอป MIX Image Prompt Archive • วันที่ ${getLocalDateString()}]`,
      `- พรอมต์ทั้งหมด: ${items.length} รายการ | โน้ต: ${notesCount} | รายการโปรด: ${favCount} | โฟลเดอร์: ${folderNames.length}`,
      catStats ? `- หมวดหมู่: ${catStats}` : '',
      folderNames.length ? `- รายชื่อโฟลเดอร์ที่มี: ${folderNames.slice(0, 25).join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }, [items, folders, categories])

  const vaultSummary = useMemo(() => {
    if (!useVaultContext || !items.length) return ''
    return items
      .slice(0, 12)
      .map((it, idx) => {
        const tags = Array.isArray(it.tags) && it.tags.length ? it.tags.slice(0, 5).join(', ') : '-'
        return `${idx + 1}. [id:${it.id} | ${it.category || 'main'} | ${it.folder || '-'} | ${it.tool || 'AI'}] ${it.title} (Tags: ${tags})`
      })
      .join('\n')
  }, [useVaultContext, items])

  const categoryLabelMap = useMemo(() => {
    const map = new Map()
    for (const c of categories) map.set(c.id, c.label)
    return map
  }, [categories])

  const checkHealth = async (targetUrl = endpointUrl, targetKey = apiKey) => {
    const cleanUrl = (targetUrl || '').trim()
    const cleanKey = (targetKey || '').trim()
    if (!cleanKey) {
      setHealthStatus('idle')
      setHealthNote('พร้อมรองรับ DeepSeek-V4.1-Flash — วาง API Key เพื่อเริ่มเชื่อมต่อได้ทันที')
      return
    }
    if (!cleanUrl) return
    setHealthStatus('checking')
    setHealthNote('กำลังตรวจสอบ DeepSeek API Key...')
    try {
      const modelsUrl = cleanUrl.replace(/\/chat\/completions\/?$/i, '/models')
      const res = await fetch(modelsUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${cleanKey}` },
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        const available = Array.isArray(data?.data) ? data.data.map((m) => m.id).join(', ') : modelId
        setHealthStatus('ready')
        setHealthNote(`เชื่อมต่อ DeepSeek สำเร็จ (${available || modelId})`)
      } else {
        setHealthStatus('error')
        setHealthNote(data?.error?.message || `ตรวจสอบ API ไม่สำเร็จ (HTTP ${res.status})`)
      }
    } catch {
      setHealthStatus('ready')
      setHealthNote(`บันทึก API Key สำหรับ ${modelId} แล้ว (พร้อมส่งข้อความทดสอบ)`)
    }
  }

  const handleSaveConnection = (e) => {
    e?.preventDefault()
    const cleanUrl = endpointInput.trim() || DEFAULT_DEEPSEEK_ENDPOINT
    const cleanKey = apiKeyInput.trim()
    setEndpointUrl(cleanUrl)
    setEndpointInput(cleanUrl)
    setApiKey(cleanKey)
    writeStorage(STORAGE_ENDPOINT_KEY, cleanUrl)
    writeStorage(STORAGE_API_KEY, cleanKey)
    if (cleanKey) {
      flash?.('บันทึกการเชื่อมต่อ DeepSeek-V4.1-Flash เรียบร้อยแล้ว')
    } else {
      flash?.('ล้าง API Key แล้ว (สามารถนำ API Key มาต่อภายหลังได้ตลอด)')
    }
    checkHealth(cleanUrl, cleanKey)
  }

  const handleToggleModule = async (modId) => {
    const updated = personaModules.map((m) =>
      m.id === modId ? { ...m, enabled: !m.enabled, updatedAt: new Date().toISOString() } : m
    )
    setPersonaModules(updated)
    writeLocalPersonaModules(updated)
    const target = updated.find((m) => m.id === modId)
    if (!target) return
    try {
      await saveCloudPersonaModule(target)
      flash?.(`${target.enabled ? 'เปิดใช้' : 'ปิด'}โมดูล "${target.title}" แล้ว`)
    } catch {
      flash?.('อัปเดตในเครื่องแล้ว (รอซิงค์ Cloud)')
    }
  }

  const handleStartEditModule = (mod) => {
    if (editingModuleId === mod.id) {
      setEditingModuleId('')
      setEditingContent('')
      return
    }
    setEditingModuleId(mod.id)
    setEditingContent(mod.content || '')
  }

  const handleSaveModuleContent = async (modId) => {
    const target = personaModules.find((m) => m.id === modId)
    if (!target || savingModuleId) return
    setSavingModuleId(modId)
    const nextMod = {
      ...target,
      content: editingContent,
      updatedAt: new Date().toISOString(),
    }
    const updated = personaModules.map((m) => (m.id === modId ? nextMod : m))
    setPersonaModules(updated)
    writeLocalPersonaModules(updated)
    try {
      await saveCloudPersonaModule(nextMod)
      flash?.(`บันทึก "${target.title}" ลงฐานข้อมูล Firebase Cloud แล้ว`)
      setEditingModuleId('')
    } catch (err) {
      flash?.(`บันทึกลงเครื่องแล้ว (Cloud Error: ${err?.message || 'offline'})`)
    } finally {
      setSavingModuleId('')
    }
  }

  const handleResetModuleToDefault = async (modId) => {
    const def = DEFAULT_PERSONA_MODULES.find((d) => d.id === modId)
    if (!def) return
    setSavingModuleId(modId)
    const updated = personaModules.map((m) =>
      m.id === modId ? { ...def, updatedAt: new Date().toISOString() } : m
    )
    setPersonaModules(updated)
    writeLocalPersonaModules(updated)
    if (editingModuleId === modId) {
      setEditingContent(def.content)
    }
    try {
      await saveCloudPersonaModule(def)
      flash?.(`รีเซ็ต "${def.title}" กลับเป็นต้นฉบับแล้ว`)
    } catch {
      // ignore offline reset
    } finally {
      setSavingModuleId('')
    }
  }

  const handleDownloadMarkdown = async (mod) => {
    if (mod.manualUrl) {
      try {
        const res = await fetch(mod.manualUrl)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const text = await res.text()
        const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = mod.manualFile || `${mod.id}.md`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        flash?.(`ดาวน์โหลดไฟล์คู่มือ ${mod.manualFile} เรียบร้อย`)
        return
      } catch {
        // Fallback to module content below
      }
    }
    const blob = new Blob([mod.content || ''], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = mod.manualFile || `${mod.id}.md`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    flash?.(`ดาวน์โหลดไฟล์ ${mod.manualFile || mod.id + '.md'} เรียบร้อย`)
  }

  const handlePreviewManual = async (mod) => {
    setManualPreview({
      title: mod.title,
      file: mod.manualFile || `${mod.id}.md`,
      text: '',
      loading: true,
    })
    if (mod.manualUrl) {
      try {
        const res = await fetch(mod.manualUrl)
        if (res.ok) {
          const raw = await res.text()
          const maxChars = 65000
          const truncated =
            raw.length > maxChars
              ? `${raw.slice(0, maxChars)}\n\n... [แสดงตัวอย่าง ${maxChars.toLocaleString()} อักษรแรก จากทั้งหมด ${raw.length.toLocaleString()} อักษร — กดปุ่ม "ดาวน์โหลด .md ฉบับเต็ม" เพื่อเปิดอ่านทั้งหมด]`
              : raw
          setManualPreview({
            title: mod.title,
            file: mod.manualFile || `${mod.id}.md`,
            text: truncated,
            loading: false,
            mod,
          })
          return
        }
      } catch {
        // fallback to stored content
      }
    }
    setManualPreview({
      title: mod.title,
      file: mod.manualFile || `${mod.id}.md`,
      text: mod.content || '',
      loading: false,
      mod,
    })
  }

  const handleAttachFiles = async (fileList) => {
    const allFiles = Array.from(fileList || [])
    const files = allFiles.filter(
      (f) =>
        f &&
        (f.type?.startsWith('image/') ||
          /\.(jpe?g|png|webp|gif|bmp|avif|jfif)$/i.test(f.name || ''))
    )
    if (!files.length) {
      if (allFiles.length > 0) {
        flash?.('รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP, GIF)')
      }
      return
    }
    const slotsLeft = Math.max(0, 3 - attachedImages.length)
    if (slotsLeft === 0) {
      flash?.('แนบภาพได้สูงสุด 3 รูปต่อข้อความ')
      return
    }
    const nextBatch = []
    for (const file of files.slice(0, slotsLeft)) {
      try {
        const visionDataUrl = await fileToLocalPreview(file, 1024)
        const vaultThumb = await fileToLocalPreview(file, 760)
        const parsed = dataUrlToPayloadImage(visionDataUrl, file.type || 'image/jpeg')
        if (parsed) {
          nextBatch.push({
            id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            dataUrl: parsed.dataUrl,
            format: parsed.format,
            vaultThumb: vaultThumb || parsed.dataUrl,
            name: file.name || 'image.jpg',
          })
        }
      } catch {
        flash?.(`ไม่สามารถอ่านภาพ ${file.name} ได้`)
      }
    }
    if (nextBatch.length) {
      setAttachedImages((curr) => [...curr, ...nextBatch].slice(0, 3))
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handlePaste = async (e) => {
    const clipItems = Array.from(e.clipboardData?.items || [])
    const imgFiles = clipItems
      .filter((it) => it.kind === 'file' && (!it.type || it.type.startsWith('image/')))
      .map((it) => it.getAsFile())
      .filter(Boolean)
    if (imgFiles.length > 0) {
      e.preventDefault()
      await handleAttachFiles(imgFiles)
      flash?.(`วางภาพจากคลิปบอร์ดแล้ว (${imgFiles.length} รูป)`)
    }
  }

  const findLatestImageForPrompt = (upToIndex) => {
    for (let i = upToIndex; i >= 0; i--) {
      const m = chatMessages[i]
      if (m?.role === 'user' && Array.isArray(m.images)) {
        const valid = m.images.find((im) => im.vaultThumb || im.dataUrl || im.thumbUrl)
        if (valid) return valid.vaultThumb || valid.dataUrl || valid.thumbUrl
      }
    }
    return ''
  }

  const findMatchingPrompts = (pool = [], { id, title, titleMatch } = {}) => {
    if (id) {
      const byId = pool.find((it) => it.id === String(id).trim())
      if (byId) return [byId]
    }
    const needle = String(titleMatch || title || '').trim().toLowerCase()
    if (!needle) return []
    const exact = pool.filter((it) => String(it.title || '').trim().toLowerCase() === needle)
    if (exact.length > 0) return exact
    return pool.filter((it) => String(it.title || '').toLowerCase().includes(needle))
  }

  const executeReadAction = async (act, liveItems, liveFolders) => {
    if (act.action === 'search_prompts') {
      const q = String(act.query || '').trim().toLowerCase()
      const cat = act.category && act.category !== 'all' ? normalizeCategoryValue(act.category, '') : ''
      const fold = String(act.folder || '').trim().toLowerCase()
      const favOnly = Boolean(act.favoriteOnly)
      const limit = Math.min(20, Math.max(1, Number(act.limit) || 12))

      const matched = liveItems.filter((it) => {
        if (cat && it.category !== cat) return false
        if (fold && !String(it.folder || '').toLowerCase().includes(fold)) return false
        if (favOnly && !it.favorite) return false
        if (!q) return true
        const hay = [
          it.title,
          it.promptText,
          it.negativePrompt,
          it.notes,
          it.tool,
          it.folder,
          it.category,
          ...(Array.isArray(it.tags) ? it.tags : []),
        ]
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      })

      return {
        action: 'search_prompts',
        totalMatched: matched.length,
        items: matched.slice(0, limit).map((it) => ({
          id: it.id,
          title: it.title,
          category: it.category,
          folder: it.folder || '',
          tool: it.tool || '',
          favorite: Boolean(it.favorite),
          tags: Array.isArray(it.tags) ? it.tags.slice(0, 8) : [],
          promptPreview: String(it.promptText || '').slice(0, 280),
          negativePreview: String(it.negativePrompt || '').slice(0, 120),
          notesPreview: String(it.notes || '').slice(0, 140),
        })),
      }
    }

    if (act.action === 'get_prompt_detail') {
      const found = findMatchingPrompts(liveItems, act)
      if (!found.length) {
        return { action: 'get_prompt_detail', found: false, message: 'ไม่พบพรอมต์ที่ตรงกับชื่อหรือรหัสนี้ในคลัง' }
      }
      const target = found[0]
      return {
        action: 'get_prompt_detail',
        found: true,
        otherMatchesCount: Math.max(0, found.length - 1),
        item: {
          id: target.id,
          title: target.title,
          promptText: target.promptText || '',
          negativePrompt: target.negativePrompt || '',
          category: target.category || 'main',
          folder: target.folder || '',
          tool: target.tool || '',
          tags: Array.isArray(target.tags) ? target.tags : [],
          notes: target.notes || '',
          favorite: Boolean(target.favorite),
          updatedAt: target.updatedAt || '',
        },
      }
    }

    if (act.action === 'list_folders') {
      const map = new Map()
      for (const f of liveFolders || []) {
        const key = `${f.category || 'all'}::${f.name}`
        map.set(key, { name: f.name, category: f.category || 'all', count: 0 })
      }
      for (const it of liveItems) {
        if (!it.folder) continue
        const key = `${it.category || 'main'}::${it.folder}`
        const existing = map.get(key) || { name: it.folder, category: it.category || 'main', count: 0 }
        existing.count += 1
        map.set(key, existing)
      }
      return {
        action: 'list_folders',
        totalFolders: map.size,
        folders: Array.from(map.values()).slice(0, 40),
      }
    }

    if (act.action === 'get_savings_summary') {
      const [txns, accounts] = await Promise.all([
        loadCloudSavings().catch(() => readLocalSavings()),
        loadCloudAccounts().catch(() => readLocalAccounts()),
      ])
      const monthFilter = String(act.month || '').trim()
      const scoped = monthFilter
        ? txns.filter((t) => String(t.date || '').startsWith(monthFilter))
        : txns
      let totalIncome = 0
      let totalExpense = 0
      for (const t of scoped) {
        const amt = Number(t.amount) || 0
        if (t.type === 'expense') totalExpense += amt
        else totalIncome += amt
      }
      const sortedRecent = [...scoped]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .slice(0, 15)
        .map((t) => ({
          id: t.id,
          date: t.date,
          type: t.type,
          amount: Number(t.amount) || 0,
          label: t.label || '',
        }))
      return {
        action: 'get_savings_summary',
        month: monthFilter || 'all',
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
        transactionCount: scoped.length,
        recentTransactions: sortedRecent,
        accountsCount: accounts.length,
        accounts: accounts.slice(0, 10).map((a) => ({
          bankName: a.bankName || a.name || '',
          accountType: a.accountType || '',
          holderName: a.holderName || '',
        })),
      }
    }

    return { action: act.action, error: 'Unsupported read action' }
  }

  const executeWriteOrDeleteAction = async (act, { workingItems, allowDirectDelete }) => {
    const actionId = `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

    if (act.action === 'create_prompt') {
      const cleanTitle = String(act.title || '').trim().slice(0, 100) || 'พรอมต์ใหม่จากจ๋องแจ๋ง'
      const category = normalizeCategoryValue(act.category, 'main')
      const draft = {
        title: cleanTitle,
        promptText: String(act.promptText || act.content || '').trim(),
        negativePrompt: String(act.negativePrompt || '').trim(),
        category,
        folder: String(act.folder || '').trim(),
        tool: String(act.tool || (category === 'sound' ? 'Suno AI' : category === 'note' ? 'Note' : 'GPT-Image 2.5')).trim(),
        tags: Array.isArray(act.tags)
          ? act.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
          : [],
        notes: String(act.notes || '').trim(),
        favorite: Boolean(act.favorite),
        imageUrls: [],
        imageFile: null,
        precompressedPreview: '',
      }
      const saved = await onQuickSavePrompt?.(draft)
      if (saved) workingItems.unshift(saved)
      return {
        id: actionId,
        action: 'create_prompt',
        status: 'done',
        title: cleanTitle,
        detail: `บันทึกลงหมวด "${categoryLabelMap.get(category) || category}"${draft.folder ? ` • โฟลเดอร์ "${draft.folder}"` : ''} และซิงค์ Firebase แล้ว`,
        itemId: saved?.id || '',
      }
    }

    if (act.action === 'update_prompt') {
      const matches = findMatchingPrompts(workingItems, act)
      if (!matches.length) {
        return {
          id: actionId,
          action: 'update_prompt',
          status: 'error',
          title: act.titleMatch || act.id || 'ไม่พบพรอมต์',
          detail: 'ไม่พบพรอมต์ที่ตรงกับชื่อหรือรหัสนี้ในคลัง',
        }
      }
      const target = matches[0]
      const patch = act.patch && typeof act.patch === 'object' ? act.patch : act
      const nextCategory = patch.category ? normalizeCategoryValue(patch.category, target.category) : target.category
      const mergedDraft = {
        ...target,
        id: target.id,
        title: patch.title !== undefined ? String(patch.title).trim().slice(0, 100) : target.title,
        promptText: patch.promptText !== undefined ? String(patch.promptText).trim() : target.promptText,
        negativePrompt:
          patch.negativePrompt !== undefined ? String(patch.negativePrompt).trim() : target.negativePrompt,
        category: nextCategory,
        folder: patch.folder !== undefined ? String(patch.folder).trim() : target.folder,
        tool: patch.tool !== undefined ? String(patch.tool).trim() : target.tool,
        tags: Array.isArray(patch.tags)
          ? patch.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
          : target.tags,
        notes: patch.notes !== undefined ? String(patch.notes).trim() : target.notes,
        favorite: patch.favorite !== undefined ? Boolean(patch.favorite) : Boolean(target.favorite),
        imageFile: null,
        precompressedPreview: '',
      }
      const saved = await onQuickSavePrompt?.(mergedDraft)
      if (saved) {
        const idx = workingItems.findIndex((it) => it.id === target.id)
        if (idx >= 0) workingItems[idx] = saved
      }
      return {
        id: actionId,
        action: 'update_prompt',
        status: 'done',
        title: mergedDraft.title,
        detail: `อัปเดตข้อมูลในคลังและ Firebase เรียบร้อย${mergedDraft.folder ? ` • โฟลเดอร์ "${mergedDraft.folder}"` : ''}${mergedDraft.favorite ? ' • ⭐ รายการโปรด' : ''}`,
        itemId: saved?.id || target.id,
      }
    }

    if (act.action === 'delete_prompt') {
      const matches = findMatchingPrompts(workingItems, act)
      if (!matches.length) {
        return {
          id: actionId,
          action: 'delete_prompt',
          status: 'error',
          title: act.titleMatch || act.id || 'ไม่พบพรอมต์',
          detail: 'ไม่พบพรอมต์ที่ต้องการลบในคลัง',
        }
      }
      if (matches.length === 1 && allowDirectDelete) {
        const target = matches[0]
        await onDeletePromptDirect?.(target)
        const idx = workingItems.findIndex((it) => it.id === target.id)
        if (idx >= 0) workingItems.splice(idx, 1)
        return {
          id: actionId,
          action: 'delete_prompt',
          status: 'done',
          title: target.title,
          detail: 'ลบออกจากคลังและ Firebase แล้ว (กดกู้คืนได้ทันทีหากเปลี่ยนใจ)',
          itemId: target.id,
          deletedSnapshot: target,
        }
      }
      return {
        id: actionId,
        action: 'delete_prompt',
        status: 'needs_confirm',
        title: matches.length === 1 ? matches[0].title : `พบ ${matches.length} รายการที่ชื่อคล้ายกัน`,
        detail:
          matches.length === 1
            ? 'กดยืนยันเพื่อลบพรอมต์นี้ออกจากคลังและ Firebase'
            : 'เลือกรายการที่ต้องการลบจริงเพื่อความปลอดภัย',
        candidates: matches.slice(0, 5),
      }
    }

    if (act.action === 'create_folder') {
      const cleanName = String(act.name || '').trim()
      if (!cleanName) {
        return { id: actionId, action: 'create_folder', status: 'error', title: 'ชื่อโฟลเดอร์ว่าง', detail: 'กรุณาระบุชื่อโฟลเดอร์' }
      }
      const cat = act.category === 'all' ? 'all' : normalizeCategoryValue(act.category, 'main')
      await onCreateFolder?.(cleanName, cat)
      return {
        id: actionId,
        action: 'create_folder',
        status: 'done',
        title: `โฟลเดอร์ "${cleanName}"`,
        detail: `สร้างโฟลเดอร์ในหมวด "${cat === 'all' ? 'ทุกหมวด' : categoryLabelMap.get(cat) || cat}" แล้ว`,
      }
    }

    if (act.action === 'delete_folder') {
      const cleanName = String(act.name || '').trim()
      if (!cleanName) {
        return { id: actionId, action: 'delete_folder', status: 'error', title: 'ไม่พบชื่อโฟลเดอร์', detail: 'กรุณาระบุชื่อโฟลเดอร์ที่ต้องการลบ' }
      }
      if (allowDirectDelete) {
        await onDeleteFolderDirect?.(cleanName, act.category || 'all')
        return {
          id: actionId,
          action: 'delete_folder',
          status: 'done',
          title: `โฟลเดอร์ "${cleanName}"`,
          detail: 'ลบโฟลเดอร์เรียบร้อยแล้ว (พรอมต์ข้างในยังปลอดภัยอยู่ในคลัง)',
        }
      }
      return {
        id: actionId,
        action: 'delete_folder',
        status: 'needs_confirm',
        title: `โฟลเดอร์ "${cleanName}"`,
        detail: 'กดยืนยันเพื่อลบโฟลเดอร์นี้ (พรอมต์ข้างในจะไม่ถูกลบ)',
        pendingFolderName: cleanName,
        pendingFolderCategory: act.category || 'all',
      }
    }

    if (act.action === 'add_savings_txn') {
      const amt = Number(act.amount)
      if (!Number.isFinite(amt) || amt <= 0) {
        return { id: actionId, action: 'add_savings_txn', status: 'error', title: 'จำนวนเงินไม่ถูกต้อง', detail: 'กรุณาระบุจำนวนเงินมากกว่า 0 บาท' }
      }
      const txnType = act.type === 'expense' ? 'expense' : 'income'
      const txn = {
        type: txnType,
        amount: amt,
        label: String(act.label || (txnType === 'expense' ? 'รายจ่ายจากแชท' : 'รายรับจากแชท')).trim(),
        date: String(act.date || getLocalDateString()).trim(),
      }
      let savedId = `local-${Date.now()}`
      try {
        savedId = await saveCloudSavingsTxn(txn)
      } catch {
        // fallback to local
      }
      const currentTxns = readLocalSavings()
      const fullTxn = { id: savedId, ...txn, createdAt: new Date().toISOString() }
      writeLocalSavings([fullTxn, ...currentTxns])
      flash?.(`บันทึก${txnType === 'expense' ? 'รายจ่าย' : 'รายรับ'} ฿${amt.toLocaleString()} แล้ว`)
      return {
        id: actionId,
        action: 'add_savings_txn',
        status: 'done',
        title: `${txnType === 'expense' ? 'รายจ่าย' : 'รายรับ'} ฿${amt.toLocaleString()}`,
        detail: `${txn.label} • วันที่ ${txn.date} (ซิงค์เข้าหน้าเงินออมแล้ว)`,
        itemId: savedId,
      }
    }

    if (act.action === 'delete_savings_txn') {
      const txns = await loadCloudSavings().catch(() => readLocalSavings())
      let target = act.id ? txns.find((t) => t.id === String(act.id).trim()) : null
      if (!target && act.label) {
        const needle = String(act.label).trim().toLowerCase()
        target = txns.find((t) => String(t.label || '').toLowerCase().includes(needle))
      }
      if (!target) {
        return { id: actionId, action: 'delete_savings_txn', status: 'error', title: 'ไม่พบรายการเงินออม', detail: 'ไม่พบรายการเงินออมที่ตรงกับคำสั่ง' }
      }
      await deleteCloudSavingsTxn(target.id)
      writeLocalSavings(txns.filter((t) => t.id !== target.id))
      flash?.(`ลบรายการเงินออม "${target.label || target.amount}" แล้ว`)
      return {
        id: actionId,
        action: 'delete_savings_txn',
        status: 'done',
        title: `${target.type === 'expense' ? 'รายจ่าย' : 'รายรับ'} ฿${Number(target.amount || 0).toLocaleString()}`,
        detail: `ลบรายการ "${target.label || '-'}" (${target.date}) ออกจากระบบเงินออมแล้ว`,
        itemId: target.id,
        deletedTxnSnapshot: target,
      }
    }

    if (act.action === 'navigate') {
      const validPages = new Set(['home', 'prompts', 'notes', 'savings', 'favorites', 'projects', 'reports', 'profile'])
      const targetPage = validPages.has(act.page) ? act.page : 'home'
      onNavigate?.(targetPage)
      return {
        id: actionId,
        action: 'navigate',
        status: 'done',
        title: `เปิดหน้า ${targetPage}`,
        detail: 'สลับไปยังหน้าเมนูที่สั่งเรียบร้อยแล้ว',
      }
    }

    return null
  }

  const handleUndoDeletedAction = async (msgId, actionResult) => {
    if (!actionResult) return
    if (actionResult.action === 'delete_prompt' && actionResult.deletedSnapshot) {
      const snap = actionResult.deletedSnapshot
      const restored = await onQuickSavePrompt?.({
        title: snap.title,
        promptText: snap.promptText || '',
        negativePrompt: snap.negativePrompt || '',
        category: snap.category || 'main',
        folder: snap.folder || '',
        tool: snap.tool || '',
        tags: Array.isArray(snap.tags) ? snap.tags : [],
        notes: snap.notes || '',
        favorite: Boolean(snap.favorite),
        imageUrls: Array.isArray(snap.imageUrls) ? snap.imageUrls : [],
        imageFile: null,
        precompressedPreview: '',
      })
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id !== msgId
            ? m
            : {
                ...m,
                actionResults: (m.actionResults || []).map((ar) =>
                  ar.id === actionResult.id
                    ? {
                        ...ar,
                        restored: true,
                        itemId: restored?.id || ar.itemId,
                        detail: 'กู้คืนพรอมต์กลับเข้าคลังและ Firebase เรียบร้อยแล้ว',
                      }
                    : ar
                ),
              }
        )
      )
      flash?.(`กู้คืน “${snap.title}” กลับเข้าคลังแล้ว`)
    } else if (actionResult.action === 'delete_savings_txn' && actionResult.deletedTxnSnapshot) {
      const snap = actionResult.deletedTxnSnapshot
      let restoredId = `local-${Date.now()}`
      try {
        restoredId = await saveCloudSavingsTxn({
          type: snap.type,
          amount: snap.amount,
          label: snap.label,
          date: snap.date,
        })
      } catch {
        // local fallback
      }
      writeLocalSavings([{ ...snap, id: restoredId }, ...readLocalSavings()])
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id !== msgId
            ? m
            : {
                ...m,
                actionResults: (m.actionResults || []).map((ar) =>
                  ar.id === actionResult.id
                    ? { ...ar, restored: true, detail: 'กู้คืนรายการเงินออมกลับเข้าระบบแล้ว' }
                    : ar
                ),
              }
        )
      )
      flash?.('กู้คืนรายการเงินออมกลับเข้าระบบแล้ว')
    }
  }

  const handleConfirmPendingDelete = async (msgId, actionResult, candidateItem = null) => {
    if (actionResult.action === 'delete_prompt' && candidateItem) {
      await onDeletePromptDirect?.(candidateItem)
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id !== msgId
            ? m
            : {
                ...m,
                actionResults: (m.actionResults || []).map((ar) =>
                  ar.id === actionResult.id
                    ? {
                        ...ar,
                        status: 'done',
                        title: candidateItem.title,
                        detail: 'ยืนยันลบออกจากคลังและ Firebase แล้ว',
                        deletedSnapshot: candidateItem,
                        candidates: undefined,
                      }
                    : ar
                ),
              }
        )
      )
    } else if (actionResult.action === 'delete_folder' && actionResult.pendingFolderName) {
      await onDeleteFolderDirect?.(actionResult.pendingFolderName, actionResult.pendingFolderCategory || 'all')
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id !== msgId
            ? m
            : {
                ...m,
                actionResults: (m.actionResults || []).map((ar) =>
                  ar.id === actionResult.id
                    ? { ...ar, status: 'done', detail: 'ยืนยันลบโฟลเดอร์เรียบร้อยแล้ว' }
                    : ar
                ),
              }
        )
      )
    }
  }

  const handleSend = async (overrideText = null, overrideMode = null) => {
    if (sending) return
    const textToSend = (overrideText !== null ? overrideText : draftText).trim()
    const currentImages = [...attachedImages]

    if (!textToSend && currentImages.length === 0) {
      flash?.('กรุณาพิมพ์คำสั่งหรือแนบรูปภาพให้จ๋องแจ๋งช่วยวิเคราะห์ก่อนครับ')
      return
    }

    if (!apiKey.trim()) {
      setShowSettings(true)
      flash?.('ยังไม่ได้ต่อ API Key ของ DeepSeek-V4.1-Flash — สามารถวาง API Key ในแผงตั้งค่าด้านบนเมื่อพร้อมใช้งานครับ')
      return
    }

    userMutatedChatRef.current = true
    const originSessionId = activeSessionId
    const originExistingSess = chatSessions.find((s) => s.id === originSessionId) || null

    const detectedMusic =
      overrideMode === 'suno' ||
      sunoKnowledgeMode === 'always' ||
      (sunoKnowledgeMode === 'auto' && detectMusicIntentClient(textToSend))

    const effectiveMode =
      overrideMode || (currentImages.length > 0 ? 'analyze_image' : detectedMusic ? 'suno' : 'chat')
    const hasRecentImages =
      currentImages.length > 0 ||
      chatMessages
        .slice(-2)
        .some((m) => m?.role === 'user' && Array.isArray(m?.images) && m.images.length > 0)
    const isStudioTask = detectStudioIntentClient(textToSend, effectiveMode, hasRecentImages, identityLock)

    let tier = 'quick'
    if (tokenSaverMode === 'full') {
      tier = detectedMusic ? 'suno' : 'full'
    } else if (tokenSaverMode === 'eco') {
      tier = hasRecentImages ? 'studio' : detectedMusic ? 'suno' : 'quick'
    } else {
      tier = detectedMusic ? 'suno' : isStudioTask ? 'studio' : 'quick'
    }

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: textToSend || 'วิเคราะห์ภาพนี้และแตกเป็นพรอมต์สำหรับบันทึกลงคลังให้หน่อยครับ',
      images: currentImages.map((im) => ({
        format: im.format,
        dataUrl: im.dataUrl,
        vaultThumb: im.vaultThumb,
      })),
      createdAt: new Date().toISOString(),
    }

    const nextHistory = [...chatMessages, userMsg]
    setChatMessages(nextHistory)
    writeLocalChatMessages(originSessionId, nextHistory)
    if (overrideText === null) setDraftText('')
    setAttachedImages([])
    setSending(true)

    const startedAt = Date.now()
    try {
      const cleanHistory = nextHistory.filter((m) => !m.isError)
      const windowSize = tokenSaverMode === 'full' ? 12 : tier === 'quick' ? 4 : 6
      const sessionSummary = buildRollingSessionSummary(cleanHistory, windowSize)
      const systemPrompt = buildClientSystemPrompt({
        tier,
        usePersonaDb,
        personaModules,
        personaBrief,
        identityLock,
        sessionSummary,
        workspaceContext,
        vaultSummary,
        effectiveMode,
      })

      const windowSlice = cleanHistory.slice(-windowSize)
      let latestImgTurnIdx = -1
      for (let i = windowSlice.length - 1; i >= 0; i--) {
        const msg = windowSlice[i]
        if (
          msg?.role === 'user' &&
          Array.isArray(msg.images) &&
          msg.images.some((im) => !im.stripped && (im.dataUrl || im.vaultThumb || im.thumbUrl))
        ) {
          latestImgTurnIdx = i
          break
        }
      }

      let payloadHasImages = false
      const openAiMessages = [
        { role: 'system', content: systemPrompt },
        ...windowSlice.map((m, idx, arr) => {
          const isRecentImgTurn = idx >= arr.length - 3 || idx === latestImgTurnIdx
          const validImgs =
            m.role === 'user' && isRecentImgTurn && Array.isArray(m.images)
              ? m.images
                  .filter((im) => !im.stripped && (im.dataUrl || im.vaultThumb || im.thumbUrl))
                  .map((im) => im.dataUrl || im.vaultThumb || im.thumbUrl)
                  .filter((u) => typeof u === 'string' && (u.startsWith('data:image/') || u.startsWith('https://')))
              : []
          if (validImgs.length > 0) {
            payloadHasImages = true
            return {
              role: m.role,
              content: [
                ...validImgs.slice(0, 3).map((url) => ({
                  type: 'image_url',
                  image_url: { url },
                })),
                { type: 'text', text: m.text || 'ช่วยวิเคราะห์ภาพนี้และแตกเป็นพรอมต์ให้หน่อยครับ' },
              ],
            }
          }
          return { role: m.role, content: m.text || '' }
        }),
      ]

      const useThinking =
        modelId === 'deepseek-v4-pro'
          ? true
          : payloadHasImages || (tier !== 'quick' && tokenSaverMode !== 'eco')
      const maxTokens =
        tier === 'quick' && !payloadHasImages
          ? 1800
          : tier === 'studio' || payloadHasImages
          ? 6144
          : 8192

      const callDeepSeek = async (messagesPayload, allowDisableThinking = true) => {
        const reqBody = {
          model: modelId,
          messages: messagesPayload,
          max_tokens: maxTokens,
        }
        if (allowDisableThinking && modelId === 'deepseek-flash' && !useThinking && !payloadHasImages) {
          reqBody.thinking = { type: 'disabled' }
        }
        const res = await fetch(endpointUrl.trim() || DEFAULT_DEEPSEEK_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey.trim()}`,
          },
          body: JSON.stringify(reqBody),
        })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            setShowSettings(true)
          }
          throw new Error(json?.error?.message || json?.error || `DeepSeek API HTTP ${res.status}`)
        }
        return json
      }

      // Multi-round Agentic Loop: executes READ actions automatically and feeds real vault/savings data back to DeepSeek
      const conversationPayload = [...openAiMessages]
      const accumulatedUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0, effectiveInputTokens: 0 }
      let hasUsageData = false
      let finalData = null
      let finalParsed = null
      let finalReasoning = ''
      let finalFinishReason = ''
      const executedActionResults = []
      const workingItems = [...itemsRef.current]
      const allowDirectDelete = hasExplicitDeleteIntent(textToSend)

      for (let round = 0; round < 3; round++) {
        const data = await callDeepSeek(conversationPayload, round === 0)
        finalData = data
        const rawUsage = data?.usage || null
        if (rawUsage) {
          hasUsageData = true
          const inp = rawUsage.prompt_tokens ?? rawUsage.inputTokens ?? 0
          const out = rawUsage.completion_tokens ?? rawUsage.outputTokens ?? 0
          const tot = rawUsage.total_tokens ?? rawUsage.totalTokens ?? inp + out
          accumulatedUsage.inputTokens += inp
          accumulatedUsage.outputTokens += out
          accumulatedUsage.totalTokens += tot
          accumulatedUsage.effectiveInputTokens += rawUsage.effectiveInputTokens ?? inp
        }

        const choice = data?.choices?.[0]
        const choiceMsg = choice?.message
        finalFinishReason = choice?.finish_reason || ''
        const rawReply = choiceMsg?.content ?? data?.reply ?? ''
        const roundReasoning = String(choiceMsg?.reasoning_content || data?.reasoning || '').trim()
        if (roundReasoning) {
          finalReasoning = finalReasoning ? `${finalReasoning}\n\n---\n${roundReasoning}` : roundReasoning
        }

        const parsed = data?.extractedPrompt
          ? {
              cleanReply: rawReply,
              emotion: data.emotion || (detectedMusic ? 'music' : 'confident'),
              extractedPrompt: data.extractedPrompt,
              appActions: [],
            }
          : parseAssistantOutput(rawReply, detectedMusic)
        finalParsed = parsed

        const allActs = Array.isArray(parsed.appActions) ? parsed.appActions : []
        const readActs = allActs.filter((a) => READ_ACTION_TYPES.has(a.action))
        const writeActs = allActs.filter((a) => !READ_ACTION_TYPES.has(a.action))

        // Execute any write/delete actions emitted in this round
        for (const wAct of writeActs) {
          const resItem = await executeWriteOrDeleteAction(wAct, { workingItems, allowDirectDelete })
          if (resItem) executedActionResults.push(resItem)
        }

        // If READ actions were requested and we still have follow-up rounds left, fetch real data and continue seamlessly
        if (readActs.length > 0 && round < 2) {
          const readPayloads = []
          for (const rAct of readActs.slice(0, 4)) {
            const readRes = await executeReadAction(rAct, workingItems, foldersRef.current)
            readPayloads.push(readRes)
          }
          conversationPayload.push({ role: 'assistant', content: rawReply || '<APP_ACTION />' })
          conversationPayload.push({
            role: 'user',
            content: [
              '[APP_TOOL_RESULT — ข้อมูลจริงจากระบบ MIX Image Prompt Archive / Firebase]',
              JSON.stringify(readPayloads, null, 2).slice(0, 14000),
              'นำข้อมูลจริงด้านบนไปตอบลูกพี่ได้เลย (หรือหากลูกพี่สั่งแก้ไข/เซฟ/ลบต่อ ให้แนบ <APP_ACTION> ที่ต้องทำโดยอ้างอิง id จริงจากข้อมูลนี้)',
            ].join('\n'),
          })
          continue
        }
        break
      }

      const latencyMs = finalData?.metrics?.latencyMs || Math.max(1, Date.now() - startedAt)
      const normalizedUsage = hasUsageData ? accumulatedUsage : null

      const fallbackReplyText =
        executedActionResults.length > 0
          ? 'ดำเนินการจัดการข้อมูลในระบบ MIX Image Prompt Archive เรียบร้อยแล้วครับลูกพี่'
          : finalParsed?.extractedPrompt
          ? 'จ๋องแจ๋งวิเคราะห์และจัดทำพรอมต์เรียบร้อยแล้วครับ สามารถตรวจสอบและกดบันทึกลงคลังได้ทันที'
          : finalFinishReason === 'length' && finalReasoning
          ? 'คำตอบยาวเกินงบโทเคนรอบนี้ครับลูกพี่ (ดูวิธีคิดด้านล่าง หรือกดสลับโหมดโทเคนเป็น "อัตโนมัติ/ฉบับเต็ม" แล้วส่งใหม่ได้ครับ)'
          : 'ได้รับคำตอบเรียบร้อยแล้ว'

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: finalParsed?.cleanReply || fallbackReplyText,
        emotion: finalParsed?.emotion || (detectedMusic ? 'music' : 'confident'),
        reasoning: finalReasoning,
        extractedPrompt: finalParsed?.extractedPrompt || null,
        actionResults: executedActionResults,
        sunoMeta: { musicKnowledgeLoaded: tier === 'suno', promptTier: tier },
        promptTier: tier,
        modelId: finalData?.model || modelId,
        usage: normalizedUsage,
        latencyMs,
        createdAt: new Date().toISOString(),
      }

      const updatedMessages = [...nextHistory, assistantMsg]
      writeLocalChatMessages(originSessionId, updatedMessages)
      if (activeSessionIdRef.current === originSessionId) {
        setChatMessages(updatedMessages)
      }
      setHealthStatus('ready')
      setHealthNote(`เชื่อมต่อ ${modelId} สำเร็จ`)

      // Back up new user + assistant messages to Firebase Firestore asynchronously
      const existingSess = originExistingSess || {
        id: originSessionId,
        createdAt: userMsg.createdAt,
      }
      setChatSyncStatus('saving')
      saveCloudChatTurn({
        session: existingSess,
        newMessages: [userMsg, assistantMsg],
        allMessages: updatedMessages,
      })
        .then((savedSession) => {
          if (savedSession) {
            setChatSessions((prev) => {
              const merged = [savedSession, ...prev.filter((s) => s.id !== savedSession.id)]
              writeLocalChatSessions(merged)
              return merged
            })
          }
          setChatSyncStatus('cloud')
        })
        .catch(() => setChatSyncStatus('local'))
    } catch (err) {
      const errMsg = err?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ DeepSeek API'
      if (activeSessionIdRef.current === originSessionId) {
        setChatMessages((curr) => [
          ...curr,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            isError: true,
            emotion: 'apologetic',
            text: `ขออภัย จ๋องแจ๋งเชื่อมต่อ DeepSeek API ไม่สำเร็จ: ${errMsg}`,
            createdAt: new Date().toISOString(),
          },
        ])
      }
      flash?.(errMsg)
    } finally {
      setSending(false)
    }
  }

  const handleCopyValue = async (key, value) => {
    const ok = await onCopyText?.(value, 'คัดลอกข้อความเรียบร้อยแล้ว')
    if (ok !== false) {
      setCopiedFieldKey(key)
      setTimeout(() => setCopiedFieldKey((curr) => (curr === key ? '' : curr)), 2000)
    }
  }

  const handleQuickSave = async (msg, msgIdx) => {
    const ext = msg?.extractedPrompt
    if (!ext || savingId) return
    setSavingId(msg.id)
    try {
      const thumb = findLatestImageForPrompt(msgIdx)
      await onQuickSavePrompt?.({
        title: ext.title || 'พรอมต์สร้างโดยจ๋องแจ๋ง',
        promptText: ext.promptText || '',
        negativePrompt: ext.negativePrompt || '',
        category: ext.category || 'main',
        folder: '',
        tool: ext.tool || 'GPT-Image 2.5',
        tags: Array.isArray(ext.tags) ? ext.tags : [],
        notes: [
          ext.notes || '',
          ext.aspectRatio ? `Aspect Ratio: ${ext.aspectRatio}` : '',
        ]
          .filter(Boolean)
          .join(' • '),
        imageUrls: thumb ? [thumb] : [],
        imageFile: null,
        precompressedPreview: thumb || '',
      })
    } finally {
      setSavingId('')
    }
  }

  const handleOpenInEditor = (msg, msgIdx) => {
    const ext = msg?.extractedPrompt
    if (!ext) return
    const thumb = findLatestImageForPrompt(msgIdx)
    onImportToEditor?.({
      title: ext.title || 'พรอมต์สร้างโดยจ๋องแจ๋ง',
      promptText: ext.promptText || '',
      negativePrompt: ext.negativePrompt || '',
      category: ext.category || 'main',
      folder: '',
      tool: ext.tool || 'GPT-Image 2.5',
      tags: Array.isArray(ext.tags) ? ext.tags : [],
      notes: [
        ext.notes || '',
        ext.aspectRatio ? `Aspect Ratio: ${ext.aspectRatio}` : '',
      ]
        .filter(Boolean)
        .join(' • '),
      imageUrls: thumb ? [thumb] : [],
    })
  }

  const handleStartNewChat = () => {
    userMutatedChatRef.current = true
    sessionLoadSeqRef.current += 1
    const nextId = createSessionId()
    activeSessionIdRef.current = nextId
    setActiveSessionId(nextId)
    setChatMessages([])
    setAttachedImages([])
    setOpenReasoningIds(new Set())
    setLoadingSessionId('')
    setShowHistoryDrawer(false)
    flash?.('เริ่มห้องแชทใหม่แล้ว (แชทเดิมยังถูกสำรองไว้ใน Firebase คลังแชท)')
  }

  const handleSelectSession = async (sess) => {
    if (!sess?.id) return
    userMutatedChatRef.current = true
    const loadSeq = ++sessionLoadSeqRef.current
    setLoadingSessionId(sess.id)
    const cached = readLocalChatMessages(sess.id)
    activeSessionIdRef.current = sess.id
    setActiveSessionId(sess.id)
    setChatMessages(cached)
    setOpenReasoningIds(new Set())
    try {
      const cloudMsgs = await loadCloudChatMessages(sess.id)
      if (sessionLoadSeqRef.current !== loadSeq || activeSessionIdRef.current !== sess.id) return
      if (cloudMsgs.length > 0) {
        setChatMessages(cloudMsgs)
        writeLocalChatMessages(sess.id, cloudMsgs)
      }
      setChatSyncStatus('cloud')
    } catch {
      if (sessionLoadSeqRef.current === loadSeq && cached.length === 0) {
        flash?.('ไม่พบข้อความหรือขาดการเชื่อมต่อ Cloud')
      }
    } finally {
      if (sessionLoadSeqRef.current === loadSeq) {
        setLoadingSessionId('')
        setShowHistoryDrawer(false)
      }
    }
  }

  const handleDeleteSession = async (sessId, e) => {
    e?.stopPropagation()
    if (!window.confirm('ต้องการลบห้องแชทนี้ออกจากคลัง Firebase ถาวรใช่หรือไม่?')) return
    userMutatedChatRef.current = true
    setChatSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessId)
      writeLocalChatSessions(next)
      return next
    })
    if (sessId === activeSessionId) {
      sessionLoadSeqRef.current += 1
      const freshId = createSessionId()
      activeSessionIdRef.current = freshId
      setActiveSessionId(freshId)
      setChatMessages([])
      saveChatSafely([])
    }
    await deleteCloudChatSession(sessId)
    flash?.('ลบห้องแชทออกจากคลัง Firebase แล้ว')
  }

  const toggleReasoning = (id) => {
    setOpenReasoningIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <section
      className="kimi-studio-shell"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault()
          setIsDragOver(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setIsDragOver(false)
        }
      }}
      onDrop={(e) => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault()
          setIsDragOver(false)
          handleAttachFiles(e.dataTransfer.files)
        }
      }}
      onPaste={handlePaste}
    >
      {/* 1. Studio Header Card */}
      <div className="kimi-hero-card">
        <div className="kimi-hero-left">
          <div className="jongjang-hero-avatar-wrap" title="จ๋องแจ๋ง AI Studio">
            <EmotionAvatar emotionId={sending ? 'thinking' : 'greeting'} size={66} className="kimi-mascot-icon" />
          </div>
          <div className="kimi-hero-info">
            <div className="kimi-badge-row">
              <span className="kimi-aws-pill">
                {modelId === 'deepseek-v4-pro'
                  ? 'DeepSeek-V4-Pro'
                  : 'DeepSeek-V4.1-Flash'}
              </span>
              <span className={`kimi-conn-pill ${apiKey ? 'status-ready' : ''}`}>
                {apiKey ? 'พร้อมใช้งาน API' : 'รอต่อ API ภายหลัง'}
              </span>
              <span className={`kimi-conn-pill ${chatSyncStatus === 'cloud' ? 'status-ready' : ''}`}>
                {chatSyncStatus === 'cloud'
                  ? `☁️ แชทซิงค์ Firebase (${chatSessions.length})`
                  : chatSyncStatus === 'saving'
                  ? 'กำลังแบคอัพ...'
                  : '☁️ แชทออฟไลน์'}
              </span>
            </div>
            <h2>จ๋องแจ๋ง AI Studio</h2>
            <p>
              {modelId === 'deepseek-v4-pro' ? 'DeepSeek-V4-Pro' : 'DeepSeek-V4.1-Flash'} • MIX-IMAGE Art &amp; Audio • วิเคราะห์ภาพ แตกพรอมต์ และแต่งเพลง Suno v6
            </p>
          </div>
        </div>

        <div className="kimi-hero-actions">
          <select
            className="kimi-model-select"
            value={modelId}
            onChange={(e) => setModelId(e.target.value)}
            aria-label="เลือกโมเดลสมองของจ๋องแจ๋ง"
          >
            {DEEPSEEK_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`kimi-top-btn ${showHistoryDrawer ? 'active' : ''}`}
            onClick={() => setShowHistoryDrawer((p) => !p)}
            title="เปิดคลังประวัติแชทที่แบคอัพไว้บน Firebase Firestore"
          >
            <ThreeDIcon name="07_history" size={18} />
            <span>คลังแชท ({chatSessions.length})</span>
          </button>

          <button
            type="button"
            className={`kimi-top-btn ${showPersonaDrawer ? 'active' : ''}`}
            onClick={() => setShowPersonaDrawer((p) => !p)}
            title="จัดการฐานข้อมูล Persona & คู่มือ Suno v6 และ 20 ท่าทางอารมณ์"
          >
            <ThreeDIcon name="81_mascot-greeting" size={20} />
            <span>Persona ({enabledPersonaCount}/{personaModules.length})</span>
          </button>

          <button
            type="button"
            className={`kimi-top-btn ${showSettings ? 'active' : ''}`}
            onClick={() => setShowSettings((p) => !p)}
            title="ตั้งค่า DeepSeek-V4.1-Flash API Endpoint และ API Key"
          >
            <ThreeDIcon name="09_settings" size={20} />
            <span>ตั้งค่า API</span>
          </button>

          {chatMessages.length > 0 && (
            <button
              type="button"
              className="kimi-top-btn"
              onClick={handleStartNewChat}
              title="เริ่มห้องใหม่แบบ 0 tokens โดยยังเก็บห้องเก่าไว้ใน Firebase"
            >
              <ThreeDIcon name="78_utility-refresh" size={18} />
              <span>+ ห้องใหม่</span>
            </button>
          )}
        </div>
      </div>

      {/* 1b. Firebase Chat Archive Drawer */}
      {showHistoryDrawer && (
        <div className="kimi-config-card jongjang-history-card">
          <div className="kimi-config-head">
            <div>
              <strong>🕒 คลังแชทที่แบคอัพไว้บน Firebase Firestore ({chatSessions.length} ห้อง)</strong>
              <span>
                ประวัติเต็มทุกห้องเก็บบน Cloud ปลอดภัย — เวลาคุยต่อ ระบบส่งให้โมเดลเฉพาะ 4 ข้อความล่าสุด + สรุปย่อเพื่อประหยัดโทเคน
              </span>
            </div>
            <div className="jongjang-persona-tabs">
              <button type="button" className="kimi-top-btn" onClick={handleStartNewChat}>
                <span>➕ เปิดห้องใหม่ (0 โทเคนเก่า)</span>
              </button>
              <button type="button" className="secondary-button" onClick={() => setShowHistoryDrawer(false)}>
                พับเก็บ
              </button>
            </div>
          </div>

          {chatSessions.length === 0 ? (
            <p className="jongjang-history-empty">
              ยังไม่มีประวัติแชทที่แบคอัพ — ทันทีที่ลูกพี่ส่งข้อความแรก แชทจะถูกบันทึกลง Firestore อัตโนมัติครับ
            </p>
          ) : (
            <div className="jongjang-history-list">
              {chatSessions.map((sess) => {
                const isActive = sess.id === activeSessionId
                return (
                  <div
                    key={sess.id}
                    className={`jongjang-history-item ${isActive ? 'is-active' : ''}`}
                    onClick={() => handleSelectSession(sess)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleSelectSession(sess)
                      }
                    }}
                  >
                    <div className="jongjang-history-item-main">
                      <div className="jongjang-history-title-row">
                        <EmotionAvatar emotionId={sess.lastEmotion || 'greeting'} size={22} />
                        <strong>{sess.title}</strong>
                        {loadingSessionId === sess.id && <span className="kimi-ext-pill">กำลังโหลด...</span>}
                        {isActive && loadingSessionId !== sess.id && <span className="kimi-ext-pill">กำลังเปิดอยู่</span>}
                      </div>
                      {sess.preview && <p className="jongjang-history-preview">{sess.preview}</p>}
                      <div className="jongjang-module-badges">
                        <span className="kimi-ext-pill">{sess.messageCount} ข้อความ</span>
                        {sess.totalTokens > 0 && (
                          <span className="kimi-ext-pill">{sess.totalTokens.toLocaleString()} tokens รวม</span>
                        )}
                        {sess.rollingSummary && <span className="kimi-ext-pill">🧠 มีสรุปความจำย่อ</span>}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="kimi-mini-copy"
                      onClick={(e) => handleDeleteSession(sess.id, e)}
                      title="ลบห้องแชทนี้"
                    >
                      ลบ
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. DeepSeek-V4.1-Flash API Setup Drawer */}
      {showSettings && (
        <form className="kimi-config-card" onSubmit={handleSaveConnection}>
          <div className="kimi-config-head">
            <div>
              <strong>🔐 เชื่อมต่อ DeepSeek-V4.1-Flash API สำหรับ จ๋องแจ๋ง</strong>
              <span>วาง DeepSeek API Key (หรือ OpenAI-compatible Endpoint) ได้ภายหลัง ระบบเก็บ Key ไว้เฉพาะในเบราว์เซอร์ของคุณ</span>
            </div>
            {healthNote && <span className={`kimi-health-msg ${healthStatus}`}>{healthNote}</span>}
          </div>

          <div className="kimi-config-grid">
            <label className="kimi-config-field">
              <span>DeepSeek API Key (นำมาใส่ภายหลังได้)</span>
              <div className="kimi-passcode-row">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="sk-..."
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="kimi-eye-btn"
                  onClick={() => setShowApiKey((p) => !p)}
                  aria-label="แสดงหรือซ่อน API Key"
                >
                  <Icon name={showApiKey ? 'eye-off' : 'eye'} />
                </button>
              </div>
            </label>

            <label className="kimi-config-field">
              <span>DeepSeek API Endpoint (OpenAI Compatible)</span>
              <input
                type="url"
                value={endpointInput}
                onChange={(e) => setEndpointInput(e.target.value)}
                placeholder="https://api.deepseek.com/v1/chat/completions"
              />
            </label>
          </div>

          <div className="kimi-config-actions">
            <button type="submit" className="primary-button">
              <ThreeDIcon name="58_state-success" size={18} />
              <span>บันทึกการตั้งค่า DeepSeek API</span>
            </button>
            <button type="button" className="secondary-button" onClick={() => setShowSettings(false)}>
              ซ่อนแผงตั้งค่า
            </button>
          </div>
        </form>
      )}

      {/* 3. Structured 5-Module Persona DB & 20-Emotion Expression Panel */}
      {showPersonaDrawer && (
        <div className="kimi-config-card kimi-persona-card">
          <div className="kimi-config-head">
            <div>
              <strong>🧬 ฐานข้อมูล Persona, SOP, โปรไฟล์ลูกพี่ &amp; คู่มือ Suno v6</strong>
              <span>
                จัดเก็บลง Cloud Firestore (<code className="jongjang-inline-code">persona_modules</code>) และเชื่อมเข้าฐานความรู้ของจ๋องแจ๋ง (DeepSeek-V4.1-Flash)
              </span>
            </div>
            <div className="jongjang-persona-tabs">
              <button
                type="button"
                className={`kimi-top-btn ${personaTab === 'modules' ? 'active' : ''}`}
                onClick={() => setPersonaTab('modules')}
              >
                <span>📚 5 โมดูลความรู้</span>
              </button>
              <button
                type="button"
                className={`kimi-top-btn ${personaTab === 'emotions' ? 'active' : ''}`}
                onClick={() => setPersonaTab('emotions')}
              >
                <span>🎭 20 ท่าทางอารมณ์</span>
              </button>
              <button type="button" className="secondary-button" onClick={() => setShowPersonaDrawer(false)}>
                พับเก็บ
              </button>
            </div>
          </div>

          {personaTab === 'modules' ? (
            <>
              <div className="jongjang-modules-grid">
                {personaModules.map((mod) => {
                  const isEditing = editingModuleId === mod.id
                  return (
                    <div key={mod.id} className={`jongjang-module-card ${mod.enabled ? 'is-enabled' : 'is-disabled'}`}>
                      <div className="jongjang-module-top">
                        <label className="jongjang-module-check">
                          <input
                            type="checkbox"
                            checked={Boolean(mod.enabled)}
                            onChange={() => handleToggleModule(mod.id)}
                          />
                          <div>
                            <strong>{mod.title}</strong>
                            <div className="jongjang-module-badges">
                              <span className="kimi-ext-pill">{mod.badge}</span>
                              <span className="kimi-ext-pill">
                                {mod.activation === 'always' ? '🔒 ตัวตนหลัก ใช้งานตลอด' : '🎵 โหลดเมื่อทำเพลง / Suno'}
                              </span>
                              <span className="kimi-ext-pill">
                                ฉบับเต็ม {formatBytes(mod.fullSizeBytes || mod.content?.length)}
                              </span>
                            </div>
                          </div>
                        </label>

                        <div className="jongjang-module-btns">
                          <button
                            type="button"
                            className="kimi-mini-copy"
                            onClick={() => handlePreviewManual(mod)}
                            title="เปิดดูเนื้อหา .md"
                          >
                            📖 อ่าน .md
                          </button>
                          <button
                            type="button"
                            className="kimi-mini-copy"
                            onClick={() => handleDownloadMarkdown(mod)}
                            title="ดาวน์โหลดไฟล์ .md"
                          >
                            ⬇️ โหลด .md
                          </button>
                          <button
                            type="button"
                            className="kimi-mini-copy"
                            onClick={() => handleStartEditModule(mod)}
                          >
                            {isEditing ? 'ปิดตัวแก้ไข' : '✏️ แก้ไข'}
                          </button>
                        </div>
                      </div>

                      <p className="jongjang-module-desc">{mod.description}</p>

                      {isEditing && (
                        <div className="jongjang-module-editor">
                          <textarea
                            className="kimi-persona-textarea"
                            rows={8}
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                          />
                          <div className="kimi-config-actions">
                            <button
                              type="button"
                              className="primary-button"
                              disabled={savingModuleId === mod.id}
                              onClick={() => handleSaveModuleContent(mod.id)}
                            >
                              <span>{savingModuleId === mod.id ? 'กำลังบันทึก...' : '💾 บันทึกทับขึ้น Cloud'}</span>
                            </button>
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => handleResetModuleToDefault(mod.id)}
                            >
                              ↺ คืนค่าต้นฉบับไฟล์แนบ
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              <div className="jongjang-extra-brief">
                <span className="jongjang-extra-label">
                  ✏️ โน้ตเสริมเฉพาะรอบนี้ (เพิ่มต่อท้ายข้อมูลทั้ง 5 โมดูลชั่วคราว):
                </span>
                <textarea
                  className="kimi-persona-textarea"
                  rows={2}
                  value={personaBrief}
                  onChange={(e) => setPersonaBrief(e.target.value)}
                  placeholder="ตัวอย่าง: วันนี้เน้นงานโปสเตอร์คอนเสิร์ตสัดส่วน 4:5 โทนเข้ม หรูหรา หรือเพลงแนว Cyber-Molam..."
                />
              </div>
            </>
          ) : (
            <div className="jongjang-emotions-panel">
              <div className="jongjang-emotion-notice">
                <strong>🎭 ระบบสลับท่าทางจ๋องแจ๋ง 20 อารมณ์ (พร้อมรับไฟล์ PNG 20 ท่าทาง)</strong>
                <p>
                  จ๋องแจ๋งจะเลือก <code>emotionId</code> ให้ตรงกับน้ำเสียงของคำตอบแต่ละครั้งโดยอัตโนมัติ (เช่น ดีใจ, วิเคราะห์, แต่งเพลง, ทักท้วงความเสี่ยง) — หากวางไฟล์ PNG ชื่อ{' '}
                  <code>public/icons/mascot/emotions/01_idle.png</code> ถึง <code>20_celebrate.png</code> ระบบจะแสดงรูปท่าทางทั้ง 20 แบบทันที (ตอนนี้แสดงไอคอน 3D ประจำระบบรอรับไฟล์อยู่ครับ)
                </p>
              </div>
              <div className="jongjang-emotions-grid">
                {JONGJANG_EMOTIONS.map((emo) => (
                  <div key={emo.id} className="jongjang-emotion-card">
                    <EmotionAvatar emotionId={emo.id} size={42} />
                    <div>
                      <strong>
                        {emo.num}. {emo.emoji} {emo.label}
                      </strong>
                      <span>
                        <code>{emo.num}_{emo.id}.png</code> • {emo.hint}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full Markdown Manual Viewer Modal */}
      {manualPreview && (
        <div className="jongjang-manual-modal-backdrop" onClick={() => setManualPreview(null)}>
          <div className="jongjang-manual-modal" onClick={(e) => e.stopPropagation()}>
            <div className="jongjang-manual-head">
              <div>
                <strong>{manualPreview.title}</strong>
                <span>ไฟล์: {manualPreview.file}</span>
              </div>
              <div className="jongjang-module-btns">
                {manualPreview.mod && (
                  <button
                    type="button"
                    className="kimi-mini-copy"
                    onClick={() => handleDownloadMarkdown(manualPreview.mod)}
                  >
                    ⬇️ ดาวน์โหลด .md ฉบับเต็ม
                  </button>
                )}
                <button type="button" className="kimi-mini-copy" onClick={() => setManualPreview(null)}>
                  ✕ ปิด
                </button>
              </div>
            </div>
            <pre className="jongjang-manual-pre">
              {manualPreview.loading ? 'กำลังโหลดไฟล์ .md...' : manualPreview.text}
            </pre>
          </div>
        </div>
      )}

      {/* 4. Memory, Suno & Extraction Mode Toggles */}
      <div className="kimi-controls-bar">
        <label className={`kimi-toggle-pill ${identityLock ? 'active' : ''}`}>
          <input
            type="checkbox"
            checked={identityLock}
            onChange={(e) => setIdentityLock(e.target.checked)}
          />
          <span>🔒 ล็อคใบหน้า</span>
        </label>

        <label className={`kimi-toggle-pill ${usePersonaDb ? 'active' : ''}`}>
          <input
            type="checkbox"
            checked={usePersonaDb}
            onChange={(e) => setUsePersonaDb(e.target.checked)}
          />
          <span>🧬 Persona ({enabledPersonaCount}/{personaModules.length})</span>
        </label>

        <button
          type="button"
          className={`kimi-toggle-pill ${tokenSaverMode !== 'full' ? 'active' : ''}`}
          onClick={() =>
            setTokenSaverMode((curr) => (curr === 'auto' ? 'eco' : curr === 'eco' ? 'full' : 'auto'))
          }
          title="อัตโนมัติ: ตอบสั้นใช้น้อย ~900 tokens และเปิดความรู้เต็มเฉพาะตอนทำภาพ/Suno"
        >
          <span>
            ⚡ โทเคน:{' '}
            {tokenSaverMode === 'auto'
              ? 'อัตโนมัติ'
              : tokenSaverMode === 'eco'
              ? 'ประหยัดสุด'
              : 'ฉบับเต็ม'}
          </span>
        </button>

        <button
          type="button"
          className={`kimi-toggle-pill ${sunoKnowledgeMode !== 'off' ? 'active' : ''}`}
          onClick={() =>
            setSunoKnowledgeMode((curr) => (curr === 'auto' ? 'always' : curr === 'always' ? 'off' : 'auto'))
          }
          title="สลับโหมดใช้คู่มือ Suno v6 139 หน้า & เติมวิญญาณเพลง AI"
        >
          <span>
            🎵 Suno v6:{' '}
            {sunoKnowledgeMode === 'auto'
              ? 'อัตโนมัติ'
              : sunoKnowledgeMode === 'always'
              ? 'เปิดตลอด'
              : 'ปิด'}
          </span>
        </button>

        <label className={`kimi-toggle-pill ${useVaultContext ? 'active' : ''}`}>
          <input
            type="checkbox"
            checked={useVaultContext}
            onChange={(e) => setUseVaultContext(e.target.checked)}
          />
          <span>📚 คลัง ({Math.min(12, items.length)})</span>
        </label>

        <button
          type="button"
          className={`kimi-toggle-pill ${showTokenSummary ? 'active' : ''}`}
          onClick={() => setShowTokenSummary((prev) => !prev)}
          title="ดูสรุปการใช้โทเคนทั้งหมดในแชท"
        >
          <span>📊 สรุปโทเคน ({tokenSummaryStats.allChatsTotal.toLocaleString()})</span>
        </button>
      </div>

      {/* 4b. Token Usage Summary Panel (All Chats & Current Chat) */}
      {showTokenSummary && (
        <div className="kimi-config-card jongjang-token-summary-card">
          <div className="kimi-config-head">
            <div>
              <strong>📊 สรุปการใช้โทเคนทั้งหมดในแชท</strong>
              <span>
                รวมยอดโทเคนจากห้องแชทปัจจุบันและประวัติทุกห้องที่บันทึกไว้ ({tokenSummaryStats.totalSessionsCount} ห้องแชท)
              </span>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowTokenSummary(false)}
            >
              พับเก็บ
            </button>
          </div>

          <div className="jongjang-token-stats-grid">
            <div className="jongjang-token-stat-tile is-primary">
              <span>โทเคนรวมทุกห้องแชท</span>
              <strong>{tokenSummaryStats.allChatsTotal.toLocaleString()}</strong>
              <small>ทั้งหมด {tokenSummaryStats.totalSessionsCount} ห้องแชท</small>
            </div>
            <div className="jongjang-token-stat-tile">
              <span>ห้องแชทปัจจุบัน</span>
              <strong>{tokenSummaryStats.currentTotal.toLocaleString()}</strong>
              <small>{tokenSummaryStats.currentTurns} รอบที่จ๋องแจ๋งตอบ</small>
            </div>
            <div className="jongjang-token-stat-tile">
              <span>ฝั่งส่งเข้า (Input)</span>
              <strong>{tokenSummaryStats.currentInput.toLocaleString()}</strong>
              <small>พรอมต์ + ภาพ + บริบทห้องนี้</small>
            </div>
            <div className="jongjang-token-stat-tile">
              <span>ฝั่งตอบกลับ (Output)</span>
              <strong>{tokenSummaryStats.currentOutput.toLocaleString()}</strong>
              <small>คำตอบ + วิธีคิดห้องนี้</small>
            </div>
          </div>

          {tokenSummaryStats.sessionBreakdown.length > 0 && (
            <div className="jongjang-token-session-list">
              {tokenSummaryStats.sessionBreakdown.map((sess) => {
                const ratio =
                  tokenSummaryStats.allChatsTotal > 0
                    ? Math.max(4, Math.round((sess.totalTokens / tokenSummaryStats.allChatsTotal) * 100))
                    : 0
                return (
                  <div key={sess.id} className={`jongjang-token-session-row ${sess.isActive ? 'is-active' : ''}`}>
                    <div className="jongjang-token-session-meta">
                      <strong>{sess.title}</strong>
                      <span>
                        {sess.totalTokens.toLocaleString()} tokens • {sess.messageCount} ข้อความ
                      </span>
                    </div>
                    <div className="jongjang-token-bar-track">
                      <div className="jongjang-token-bar-fill" style={{ width: `${ratio}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. Chat Conversation Area */}
      <div className="kimi-chat-board">
        {chatMessages.length === 0 ? (
          <div className="kimi-empty-welcome">
            <EmotionAvatar emotionId="greeting" size={76} />
            <h3>สวัสดีครับลูกพี่! จ๋องแจ๋งพร้อมช่วยวิเคราะห์ภาพ แตกพรอมต์ และแต่งเพลง Suno v6 แล้ว</h3>
            <p>
              โหลดฐานข้อมูล Persona, SOP 6 ขั้น, โปรไฟล์ MIX-IMAGE และคู่มือ Suno v6 ฉบับ 139 หน้าเรียบร้อย ลากรูปมาวาง, <code className="jongjang-inline-code">Ctrl+V</code> หรือพิมพ์โจทย์ได้เลย
            </p>
            <div className="kimi-starter-chips">
              <button
                type="button"
                className="kimi-starter-chip"
                onClick={() => fileInputRef.current?.click()}
              >
                🖼️ แนบรูปให้จ๋องแจ๋งแกะพรอมต์
              </button>
              <button
                type="button"
                className="kimi-starter-chip"
                onClick={() =>
                  setDraftText(
                    'ช่วยแต่งเพลงไทยสไตล์ R&B / Pop Ballad เศร้าลึกเกี่ยวกับฝนตกคืนเหงาบน Suno v6 พร้อม Style Prompt, Exclude Styles และเนื้อ 2 ชุด (ฉบับเผยแพร่ + สะกดตามเสียง)'
                  )
                }
              >
                🎵 ทดลองแต่งเพลง Suno v6 + คำอ่านไทย
              </button>
              <button
                type="button"
                className="kimi-starter-chip"
                onClick={() =>
                  setDraftText(
                    'ช่วยคิดพรอมต์ Key Visual สไตล์ Cyberpunk Sci-Fi ให้ร้าน MIX-IMAGE Art & Audio 1 ชุดที่ดีที่สุด'
                  )
                }
              >
                💡 คิด Key Visual ตามโปรไฟล์ MIX-IMAGE
              </button>
            </div>
          </div>
        ) : (
          <div className="kimi-messages-list">
            {chatMessages.map((msg, idx) => {
              const isSoundPrompt = msg.extractedPrompt?.category === 'sound'
              return (
                <article
                  key={msg.id}
                  className={`kimi-msg-row ${msg.role === 'user' ? 'is-user' : 'is-assistant'} ${msg.isError ? 'is-error' : ''}`}
                >
                  <div className="kimi-msg-avatar" title={msg.role === 'user' ? 'ลูกพี่ (MIX-IMAGE)' : 'จ๋องแจ๋ง'}>
                    {msg.role === 'user' ? (
                      <img
                        src="./brand/user-profile-mix.jpg"
                        alt="ลูกพี่ (MIX-IMAGE)"
                        className="user-chat-avatar"
                        width={34}
                        height={34}
                        loading="lazy"
                      />
                    ) : (
                      <EmotionAvatar emotionId={msg.emotion || 'idle'} size={34} />
                    )}
                  </div>
                  <div className="kimi-msg-bubble">
                    <div className="kimi-msg-meta">
                      <div className="jongjang-msg-sender-row">
                        <strong>{msg.role === 'user' ? 'ลูกพี่ (MIX-IMAGE)' : 'จ๋องแจ๋ง'}</strong>
                      </div>
                    </div>

                    {Array.isArray(msg.images) && msg.images.length > 0 && (
                      <div className="kimi-msg-images">
                        {msg.images.map((im, i) =>
                          im.dataUrl || im.vaultThumb || im.thumbUrl ? (
                            <img
                              key={i}
                              src={im.dataUrl || im.vaultThumb || im.thumbUrl}
                              alt={`Attached ${i + 1}`}
                              className="kimi-msg-thumb"
                            />
                          ) : (
                            <span key={i} className="kimi-stripped-img-tag">🖼️ ภาพในประวัติเดิม</span>
                          )
                        )}
                      </div>
                    )}

                    <div className="kimi-msg-text">{renderFormattedText(msg.text)}</div>

                    {Array.isArray(msg.actionResults) && msg.actionResults.length > 0 && (
                      <div className="jongjang-action-results-list">
                        {msg.actionResults.map((ar) => {
                          const badgeText =
                            ar.restored
                              ? '↺ กู้คืนแล้ว'
                              : ar.status === 'error'
                              ? '❌ ไม่สำเร็จ'
                              : ar.status === 'needs_confirm'
                              ? '⚠️ รอยืนยัน'
                              : ar.action === 'delete_prompt' || ar.action === 'delete_folder' || ar.action === 'delete_savings_txn'
                              ? '🗑️ ลบแล้ว'
                              : ar.action === 'update_prompt'
                              ? '✏️ อัปเดตแล้ว'
                              : '✅ ดำเนินการแล้ว'
                          return (
                            <div
                              key={ar.id || `${ar.action}-${ar.title}`}
                              className={`jongjang-action-card is-${ar.restored ? 'done' : ar.status || 'done'}`}
                            >
                              <div className="jongjang-action-card-top">
                                <span className="jongjang-action-badge">{badgeText}</span>
                                <strong>{ar.title}</strong>
                              </div>
                              {ar.detail && <p className="jongjang-action-detail">{ar.detail}</p>}

                              <div className="jongjang-action-btns">
                                {ar.status === 'done' &&
                                  !ar.restored &&
                                  ar.itemId &&
                                  (ar.action === 'create_prompt' || ar.action === 'update_prompt') && (
                                    <button
                                      type="button"
                                      className="kimi-mini-copy"
                                      onClick={() => onOpenPromptById?.(ar.itemId)}
                                    >
                                      👁️ เปิดดูในคลัง
                                    </button>
                                  )}

                                {ar.status === 'done' &&
                                  !ar.restored &&
                                  (ar.deletedSnapshot || ar.deletedTxnSnapshot) && (
                                    <button
                                      type="button"
                                      className="kimi-mini-copy"
                                      onClick={() => handleUndoDeletedAction(msg.id, ar)}
                                    >
                                      ↺ กู้คืน (Undo)
                                    </button>
                                  )}

                                {ar.status === 'needs_confirm' && Array.isArray(ar.candidates) &&
                                  ar.candidates.map((cand) => (
                                    <button
                                      key={cand.id}
                                      type="button"
                                      className="kimi-mini-copy is-danger"
                                      onClick={() => handleConfirmPendingDelete(msg.id, ar, cand)}
                                    >
                                      🗑️ ยืนยันลบ “{cand.title}”
                                    </button>
                                  ))}

                                {ar.status === 'needs_confirm' && ar.action === 'delete_folder' && (
                                  <button
                                    type="button"
                                    className="kimi-mini-copy is-danger"
                                    onClick={() => handleConfirmPendingDelete(msg.id, ar)}
                                  >
                                    🗑️ ยืนยันลบโฟลเดอร์ “{ar.pendingFolderName}”
                                  </button>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {msg.reasoning && (
                      <div className="kimi-reasoning-box">
                        <button
                          type="button"
                          className="kimi-reasoning-toggle"
                          onClick={() => toggleReasoning(msg.id)}
                        >
                          {openReasoningIds.has(msg.id)
                            ? '▾ ซ่อนวิธีคิดของจ๋องแจ๋ง (Reasoning)'
                            : '▸ ดูวิธีคิดของจ๋องแจ๋ง (Reasoning)'}
                        </button>
                        {openReasoningIds.has(msg.id) && (
                          <pre className="kimi-reasoning-content">{msg.reasoning}</pre>
                        )}
                      </div>
                    )}

                    {msg.extractedPrompt && (
                      <div className="kimi-extracted-card">
                        <div className="kimi-extracted-header">
                          <div>
                            <span className="kimi-ext-eyebrow">
                              {isSoundPrompt
                                ? '🎵 แพ็กเพลง Suno v6 พร้อมบันทึกลงคลัง'
                                : '✨ โครงสร้างพรอมต์พร้อมนำเข้าคลัง'}
                            </span>
                            <h4>{msg.extractedPrompt.title || 'พรอมต์จากจ๋องแจ๋ง AI'}</h4>
                          </div>
                          <div className="kimi-ext-badges">
                            <span className="kimi-ext-pill">
                              {categoryLabelMap.get(msg.extractedPrompt.category) || msg.extractedPrompt.category}
                            </span>
                            {msg.extractedPrompt.tool && (
                              <span className="kimi-ext-pill">{msg.extractedPrompt.tool}</span>
                            )}
                            {msg.extractedPrompt.aspectRatio && (
                              <span className="kimi-ext-pill">{msg.extractedPrompt.aspectRatio}</span>
                            )}
                          </div>
                        </div>

                        <div className="kimi-ext-block">
                          <div className="kimi-ext-block-head">
                            <strong>{isSoundPrompt ? 'Style Prompt & Lyrics (Suno v6)' : 'Positive Prompt'}</strong>
                            <button
                              type="button"
                              className="kimi-mini-copy"
                              onClick={() => handleCopyValue(`${msg.id}-pos`, msg.extractedPrompt.promptText)}
                            >
                              {copiedFieldKey === `${msg.id}-pos` ? '✓ คัดลอกแล้ว' : 'คัดลอก'}
                            </button>
                          </div>
                          <p style={{ whiteSpace: 'pre-wrap' }}>{msg.extractedPrompt.promptText}</p>
                        </div>

                        {msg.extractedPrompt.negativePrompt && (
                          <div className="kimi-ext-block">
                            <div className="kimi-ext-block-head">
                              <strong>{isSoundPrompt ? 'Exclude Styles (คำนามโดด)' : 'Negative Prompt'}</strong>
                              <button
                                type="button"
                                className="kimi-mini-copy"
                                onClick={() =>
                                  handleCopyValue(`${msg.id}-neg`, msg.extractedPrompt.negativePrompt)
                                }
                              >
                                {copiedFieldKey === `${msg.id}-neg` ? '✓ คัดลอกแล้ว' : 'คัดลอก'}
                              </button>
                            </div>
                            <p>{msg.extractedPrompt.negativePrompt}</p>
                          </div>
                        )}

                        {msg.extractedPrompt.tags?.length > 0 && (
                          <div className="kimi-ext-tags">
                            {msg.extractedPrompt.tags.map((t) => (
                              <span key={t} className="tag-pill">#{t}</span>
                            ))}
                          </div>
                        )}

                        {msg.extractedPrompt.notes && (
                          <p className="kimi-ext-notes">📝 {msg.extractedPrompt.notes}</p>
                        )}

                        <div className="kimi-ext-actions">
                          <button
                            type="button"
                            className="primary-button"
                            onClick={() => handleQuickSave(msg, idx)}
                            disabled={savingId === msg.id}
                          >
                            <ThreeDIcon name="58_state-success" size={18} />
                            <span>{savingId === msg.id ? 'กำลังบันทึก...' : 'บันทึกเข้าคลังพรอมต์ทันที'}</span>
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => handleOpenInEditor(msg, idx)}
                          >
                            <ThreeDIcon name="19_action-edit-prompt" size={18} />
                            <span>เปิดแก้ไขในฟอร์มก่อนบันทึก</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              )
            })}

            {sending && (
              <div className="kimi-msg-row is-assistant is-loading">
                <div className="kimi-msg-avatar">
                  <EmotionAvatar emotionId="thinking" size={34} />
                </div>
                <div className="kimi-msg-bubble">
                  <div className="kimi-typing-indicator">
                    <span />
                    <span />
                    <span />
                    <p>จ๋องแจ๋งกำลังดึงข้อมูลและจัดการคำสั่งในระบบ MIX Image...</p>
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        )}
      </div>

      {/* 6. Multimodal Composer Card */}
      <div className={`kimi-composer-card ${isDragOver ? 'is-drag-over' : ''}`}>
        <div className="kimi-quick-chips-row">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q.id}
              type="button"
              className="kimi-quick-chip"
              onClick={() => {
                if (attachedImages.length > 0 || q.mode === 'chat' || q.mode === 'suno') {
                  if (q.mode === 'suno') {
                    setDraftText((prev) =>
                      prev.trim() ? prev : `${q.text}\n\n[หัวข้อ/อารมณ์เพลงที่ต้องการ]: `
                    )
                    flash?.('ใส่แม่แบบคำสั่ง Suno v6 แล้ว พิมพ์โจทย์เพลงต่อท้ายแล้วกดส่งได้เลยครับ')
                  } else {
                    handleSend(q.text, q.mode)
                  }
                } else {
                  setDraftText(q.text)
                  flash?.('ใส่คำสั่งตัวอย่างแล้ว กรุณาแนบรูปหรือพิมพ์ปรับแก้ได้เลยครับ')
                }
              }}
            >
              {q.label}
            </button>
          ))}
        </div>

        {attachedImages.length > 0 && (
          <div className="kimi-attached-preview-strip">
            {attachedImages.map((im) => (
              <div key={im.id} className="kimi-attached-item">
                <img src={im.dataUrl} alt={im.name} />
                <button
                  type="button"
                  className="kimi-remove-attach"
                  onClick={() => setAttachedImages((curr) => curr.filter((x) => x.id !== im.id))}
                  aria-label="ลบรูปที่แนบ"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="kimi-input-row">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => handleAttachFiles(e.target.files)}
          />

          <button
            type="button"
            className="kimi-attach-btn"
            onClick={() => fileInputRef.current?.click()}
            title="แนบรูปภาพ (รองรับลากวาง หรือ Ctrl+V)"
            aria-label="แนบรูปภาพ"
          >
            <ThreeDIcon name="36_workspace-image" size={24} />
          </button>

          <textarea
            className="kimi-chat-input"
            rows={2}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            placeholder="ลากรูป / Ctrl+V หรือสั่งงานจ๋องแจ๋ง (ดึงพรอมต์ในคลัง, เขียนแล้วเซฟ, แก้ไข/ลบข้อมูล, แต่งเพลง Suno v6)..."
          />

          <button
            type="button"
            className="kimi-send-btn"
            onClick={() => handleSend()}
            disabled={sending || (!draftText.trim() && attachedImages.length === 0)}
          >
            <ThreeDIcon name="57_ai-magic" size={22} />
            <span>{sending ? 'กำลังคิด...' : 'ส่งให้จ๋องแจ๋ง'}</span>
          </button>
        </div>
      </div>
    </section>
  )
})
