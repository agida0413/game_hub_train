// 「내릴게요」 v3 「꾸벅」 — 출퇴근 열차에서 꾹 누르면 존다. 자리가 나면 잽싸게 앉고, 내릴 역에서는 문이 닫히기 전에 '내릴게요'. (2026-11-25 전면 개편)
//   규칙 · 노선 만들기 · 한 틱 · 별 기준(잘하는 사람 흉내)은 engine.js (순수 함수) · 사람 흉내 봇은 bots.js · AI 말 자리는 voice.js
//   기기 저장은 store.js (kyj.train.v2 안의 v3 칸 — 옛 판 기록은 그대로) · 지표는 metrics.js · 효과음은 sfx.js · 안내 대본은 tutorial.js
//   사진: 서 있을 때 = 맞은편 좌석(seats.webp) + 앞사람 셋(p_*.webp) · 앉으면 = 창가 자리(cover.webp). 음악 = ride.mp3(반복) · seat.mp3(제때 내림)
//   눈을 감으면: 화면이 어둡고 흐려지며 고개만큼 기운다 · 노선도는 사라지고 방송 글자는 흐림 · 문 열린 빛 · 스치는 빛만 보인다
import { useEffect, useMemo, useRef, useState } from 'react'
import { exp, shareUrl as gameShareUrl, track } from '../../../platform/index.js'   // 막간 공용 약속만 (허브 · 다른 게임 · 앱 전역은 가져오지 않는다)
import { visitorId as getPlayerId } from '../../../platform/net.js'
import {
  Armchair, ArrowRight, Check, DoorOpen, Eye, FastForward, Flag, Frown, Hand as Palm, Lightbulb, Megaphone, Moon, MoonStar, Music,
  PersonStanding, Pointer, RotateCcw, Share2, Star, Sunrise, Sunset, TrainFront, Trophy, VolumeX, X, Zap,
} from 'lucide-react'
import {
  CLOSE_CALL, CODE_RE, LINES, LINE_NAMES, STAR_AT, TICK, depthOf, enterTap, generateRide, initState, isDaily, keepTap, nodFrac, outcomeKey, restPts, shareText, starsFor, step, todayCode, view,
} from './engine.js'
import { makeVoice } from './voice.js'
import { HOLD_CUE, LESSONS, TILT_WARN, TUTORIAL, lineTips } from './tutorial.js'
import { CoachFinger, CoachLine, HelpButton, MoreGames, useCoach, useFirstTouch, useRunGuard } from '../../../platform/react.js'
import { loadBest, loadMusic, loadSeen, saveDay, saveMusic, saveSeen, trainCoachStore } from './store.js'
import { bumpSound, chimeSound, deepSound, dingSound, doorSound, rideSound, sleepSound, whooshSound } from './sfx.js'
import { ARMS, armOf, recordFirstTap, recordGo, recordLine, setArm, setSender } from './metrics.js'

const LINE_ICON = [Sunrise, Sunset, MoonStar]
const LESSON_ICON = { Eye, Frown, Zap, FastForward, DoorOpen, Megaphone, PersonStanding, Armchair }
const END_TEXT = { ok: '제때 내렸다', close: '아슬아슬 내렸다', early: '일찍 내렸다', miss: '내릴 역을 지나쳤다' }
const OUT_MS = 1100   // 끝난 순간 연출 (문 열림 · 지나침) 뒤 결과

const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }
const hidden = () => { try { return document.visibilityState === 'hidden' } catch { return false } }
// 공유 주소 — 게임별 미리보기(서버 share_games.py: 메신저에는 「내릴게요」 제목 · 사진)를 거쳐 이 노선 #/train/코드 로 (받은 사람도 같은 노선)
const shareUrl = (code) => gameShareUrl('train', code)
// 결과 카드 날짜 '11월 25일'
const dayLabel = (code) => `${Number(code.slice(4, 6))}월 ${Number(code.slice(6, 8))}일`
function buzz(p) { try { navigator.vibrate?.(p) } catch { /* 진동 없는 기기 */ } }
const TIP_ICON = { Moon, Zap, Check, DoorOpen, Flag, Hand: Palm, Armchair }

const CSS = `
.tr{min-height:100dvh;max-width:480px;margin:0 auto;display:flex;flex-direction:column;background:#0a111d;color:#eef4ff;font-family:Pretendard,'Noto Sans KR',system-ui,sans-serif;font-size:16px;position:relative;overflow:hidden;overflow:clip;box-sizing:border-box}
.tr *{box-sizing:border-box}
.tr button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}
.tr-bg{position:absolute;inset:0;background:#16233a center/cover no-repeat;filter:brightness(.5)}
.tr-bg.dim{filter:blur(6px) brightness(.35);inset:-16px}
.tr-top{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:10px 12px 4px 96px;position:relative;z-index:3}
.tr-chip{background:#13233d;border:1px solid #ffc857;border-radius:999px;padding:6px 14px;font-weight:800;min-height:44px;display:flex;align-items:center;gap:8px;white-space:nowrap}
.tr-chip i{font-style:normal;color:#c3d2ee;font-weight:700}
.tr-mus{display:grid;place-items:center;padding:0;width:44px;height:44px;border-radius:50%;border:1px solid #ffc857;background:#13233d}
.tr-route{position:relative;z-index:3;margin:6px 24px 0;height:34px;transition:opacity .25s}
.tr-route .rail{position:absolute;left:0;right:0;top:15px;height:4px;border-radius:2px;background:#ffffff33}
.tr-route .rail i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:#ffc857}
.tr-route .d{position:absolute;top:10px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#2c3d5c;border:2px solid #0a111d}
.tr-route .d.past{background:#ffc857}
.tr-route .d.pass{background:#0a111d;border:2px dashed #7f93b8}
.tr-route .d.dest{width:26px;height:26px;margin-left:-13px;top:4px;background:#0a111d;border:2px solid #ffc857;display:grid;place-items:center;color:#ffc857}
.tr-route .train{position:absolute;top:-6px;transform:translateX(-50%);color:#fff;filter:drop-shadow(0 1px 3px #000)}
.tr-dest{position:relative;z-index:3;align-self:center;display:flex;align-items:center;gap:6px;margin-top:4px;font-weight:900;font-size:16px;transition:opacity .25s}
.tr-dest .n{display:inline-grid;place-items:center;min-width:28px;height:28px;padding:0 6px;border-radius:999px;background:#ffc857;color:#1a1305;font-size:15px}
.tr-ann{position:relative;z-index:3;display:flex;align-items:center;justify-content:center;gap:8px;margin:8px 12px 0;min-height:48px;border-radius:12px;font-weight:900;font-size:19px;background:#0a111dcc;border:1px solid #ffffff22;white-space:nowrap;overflow:hidden}
.tr-ann.on{border-color:#ffc857}
.tr-ann b{color:#ffc857}
.tr-ann .bl{filter:blur(5px);transition:filter .2s}
.tr-ann .soft{color:#c3d2ee;font-weight:700}
.tr-scene{position:relative;z-index:2;flex:1;min-height:300px;margin:8px 12px 0;border-radius:18px;overflow:hidden;background:#16233a;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;outline:none}
.tr-scene:focus-visible{box-shadow:0 0 0 3px #ffc857}
.tr-world{position:absolute;inset:-6%;transform-origin:50% 115%;transition:filter .2s}
.tr-world.ride .ph{animation:trsway 2.6s ease-in-out infinite}
@keyframes trsway{50%{transform:translate(-1%,.6%)}}
.tr-world .ph{position:absolute;inset:0;background:#16233a center/cover no-repeat}
.tr-world .ph.stand{filter:brightness(.75)}
.tr-faces{position:absolute;left:8%;right:8%;bottom:9%;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.tr-face{position:relative;aspect-ratio:3/4;border-radius:14px;overflow:hidden;border:2px solid #ffffff22;background:#16233a center/cover no-repeat;padding:0;display:block;width:100%;box-shadow:0 6px 18px #0009}
.tr-face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;-webkit-user-drag:none}
.tr-face.up img{animation:trup .5s ease forwards}
@keyframes trup{to{transform:translateY(-30%);opacity:0}}
.tr-face.open{border-color:#ffc857;box-shadow:0 0 0 4px #ffc85799,0 6px 18px #0009;animation:trpulse .7s ease-in-out infinite}
.tr-face .seat{position:absolute;inset:0;background:url(/train/img/seats.webp) no-repeat;background-size:560% auto;display:grid;place-items:center;color:#ffc857}
.tr-face .seat span{display:flex;flex-direction:column;align-items:center;gap:2px;background:#0a111dcc;border-radius:12px;padding:6px 8px;font-weight:900;font-size:15px}
.tr-face.lost{border-color:#ff7a7a}
.tr-face.new img{animation:trin .45s ease backwards}
@keyframes trin{from{transform:translateX(40%);opacity:0}}
@keyframes trpulse{50%{box-shadow:0 0 0 8px #ffc85744,0 6px 18px #0009}}
.tr-glow{position:absolute;top:0;bottom:0;width:22%;pointer-events:none;z-index:4;transition:opacity .35s}
.tr-glow.l{left:0;background:linear-gradient(90deg,#ffd27a,#ffd27a00)}
.tr-glow.r{right:0;background:linear-gradient(270deg,#ffd27a,#ffd27a00)}
.tr-streak{position:absolute;top:30%;height:40%;left:-60%;width:60%;z-index:4;pointer-events:none;background:linear-gradient(90deg,#ffffff00,#ffffffcc,#ffffff00);filter:blur(6px);animation:trstreak .8s linear forwards}
@keyframes trstreak{to{left:110%}}
.tr-seatglow{position:absolute;left:20%;right:20%;bottom:0;height:30%;z-index:4;pointer-events:none;background:radial-gradient(closest-side,#ffd27a,#ffd27a00);animation:trblink .6s ease-in-out infinite}
@keyframes trblink{50%{opacity:.35}}
.tr-lid{position:absolute;left:-10%;right:-10%;z-index:3;pointer-events:none;background:#04070d;transition-property:height;transition-timing-function:ease-out}
.tr-lid.t{top:0;border-radius:0 0 50% 50%/0 0 38% 38%;box-shadow:0 10px 30px 16px #04070dcc}
.tr-lid.b{bottom:0;border-radius:50% 50% 0 0/38% 38% 0 0;box-shadow:0 -10px 30px 16px #04070dcc}
.tr-hud{position:absolute;left:10px;top:10px;z-index:5;display:flex;align-items:center;gap:8px;background:#0a111dcc;border:1px solid #ffffff22;border-radius:999px;padding:4px 12px 4px 4px;font-weight:900;font-size:20px;color:#e6eeff}
.tr-moon{position:relative;width:36px;height:36px;display:grid;place-items:center;color:#cfe0ff}
.tr-moon svg.ring{position:absolute;inset:0;transform:rotate(-90deg)}
.tr-depth{display:flex;align-items:flex-end;gap:2px;height:18px}
.tr-depth i{width:5px;border-radius:2px;background:#ffffff33}
.tr-depth i:nth-child(1){height:7px}.tr-depth i:nth-child(2){height:12px}.tr-depth i:nth-child(3){height:18px}
.tr-depth i.on{background:#cfe0ff;box-shadow:0 0 6px #cfe0ff}
.tr-loss{position:absolute;left:134px;top:18px;z-index:5;color:#ff8a8a;font-weight:900;font-size:20px;animation:trloss 1.2s ease forwards}
@keyframes trloss{to{transform:translateY(-14px);opacity:0}}
.tr-state{position:absolute;right:10px;top:10px;z-index:5;display:flex;gap:6px}
.tr-state span{display:inline-flex;align-items:center;gap:3px;height:36px;padding:0 10px;border-radius:999px;background:#0a111dcc;border:1px solid #ffffff22;font-weight:900;font-size:15px}
.tr-dream{position:absolute;left:0;right:0;top:44%;z-index:5;margin:0;text-align:center;font-size:16px;font-weight:700;color:#cfe0ffaa;letter-spacing:.5px;animation:trdream 2.4s ease-in-out infinite;pointer-events:none}
@keyframes trdream{50%{opacity:.45}}
.tr-nb{position:absolute;right:-4px;top:22%;z-index:5;width:34%;aspect-ratio:3/4;border-radius:14px 0 0 14px;overflow:hidden;border:2px solid #ff7a7a;animation:trnb 1.3s ease forwards;pointer-events:none}
.tr-nb img{width:100%;height:100%;object-fit:cover;display:block}
.tr-nb span{position:absolute;left:4px;right:4px;bottom:4px;display:flex;align-items:center;justify-content:center;gap:4px;background:#0a111de6;border-radius:8px;font-size:14px;font-weight:900;padding:2px 4px;white-space:nowrap}
@keyframes trnb{0%{transform:translateX(100%)}15%,80%{transform:none}100%{transform:translateX(100%)}}
.tr-scene.bump .tr-world{animation:trshake .45s ease}
.tr-scene.jolt .tr-world{animation:trshake .3s ease}
@keyframes trshake{20%{translate:-3% 1%}45%{translate:3% -1%}70%{translate:-2% 0}}
.tr-scene.bump:after{content:'';position:absolute;inset:0;z-index:4;pointer-events:none;box-shadow:inset 0 0 60px 10px #ff3b3b88;animation:trfade .9s ease forwards}
@keyframes trfade{to{opacity:0}}
.tr-world.wob .ph{animation:trwob .35s ease-in-out infinite}
@keyframes trwob{50%{transform:translate(.8%,.4%)}}
.tr .onb-finger .onb-finger-cursor{display:none}
@media (hover:hover) and (pointer:fine){.tr .onb-finger .onb-finger-hand{display:none}.tr .onb-finger .onb-finger-cursor{display:block}}
.tr-holdcue{position:absolute;left:50%;top:42%;z-index:5;width:104px;height:104px;margin:-52px 0 0 -52px;pointer-events:none;display:grid;place-items:center;color:#fff}
.tr-holdcue .rg{position:absolute;inset:0;border-radius:50%;background:#0a111d99;border:3px solid #ffffff44}
.tr-holdcue svg.fill{position:absolute;inset:0;transform:rotate(-90deg)}
.tr-holdcue svg.fill circle{stroke-dasharray:302;stroke-dashoffset:302;animation:trfill 1.8s ease-in-out infinite}
@keyframes trfill{0%,18%{stroke-dashoffset:302}72%,100%{stroke-dashoffset:0}}
.tr-holdcue .onb-finger{animation:trpress 1.8s ease-in-out infinite;transform-origin:50% 30%}
.tr-holdcue .onb-finger .onb-finger-cursor{display:none}
.tr-holdcue .onb-finger .onb-finger-hand{display:block}
@keyframes trpress{0%,100%{transform:translateY(-12px) scale(1.7)}18%,72%{transform:translateY(4px) scale(1.5)}}
.tr-holdcue:after{content:'';position:absolute;inset:-40vmax;border-radius:50%;background:#04070d;opacity:0;animation:trdemo 1.8s ease-in-out infinite;z-index:-1}
@keyframes trdemo{0%,30%{opacity:0}72%{opacity:.35}100%{opacity:0}}
.tr-danger{position:absolute;inset:0;z-index:4;pointer-events:none;box-shadow:inset 0 0 80px 26px #ff2d3d;transition:opacity .12s}
.tr-letgo{position:absolute;left:50%;top:42%;z-index:5;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;display:grid;place-items:center;background:#3a0d12d9;border:3px solid #ff7a7a;color:#ffd0d0;pointer-events:none;animation:trletgo .5s ease-in-out infinite}
@keyframes trletgo{50%{transform:scale(1.14)}}
.tr-mult{position:absolute;left:134px;top:14px;z-index:5;font-weight:900;font-size:24px;color:#e6f0ff;text-shadow:0 0 12px #7fb2ff;pointer-events:none;animation:trmult 1.1s ease forwards}
@keyframes trmult{0%{transform:scale(.5);opacity:0}25%{transform:scale(1.3);opacity:1}100%{transform:translateY(-12px);opacity:0}}
.tr-dest.soon .n{background:#ff7a5c;color:#fff;animation:trsoon .7s ease-in-out infinite}
.tr-route .d.dest.soon{animation:trsoon .7s ease-in-out infinite;border-color:#ff7a5c;color:#ff7a5c}
@keyframes trsoon{50%{transform:scale(1.22);box-shadow:0 0 0 6px #ff7a5c55}}
.tr-press.warn{color:#ffc2c2;animation:trpop .25s ease}
.tr-tips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.tr-tips span{display:inline-flex;align-items:center;gap:5px;min-height:40px;padding:0 11px;border-radius:999px;font-weight:900;font-size:15px;white-space:nowrap;background:#0a111dcc}
.tr-tips .good{border:2px solid #7dffb0;color:#b9ffd4}
.tr-tips .next{border:2px solid #ffc857;color:#ffe3a3}
.tr-card-res .newbest{align-self:center;display:inline-flex;align-items:center;gap:6px;background:#ffc857;color:#1a1305;border-radius:999px;padding:4px 14px;font-weight:900;font-size:16px;animation:trpop .4s ease}
.tr-hint{position:absolute;left:10px;right:10px;top:58px;z-index:6;display:flex;align-items:center;justify-content:center;gap:8px;background:#13233de6;border:1px solid #ffc857;border-radius:12px;padding:8px 10px;font-weight:800;font-size:16px;min-height:44px;animation:trpop .3s ease}
.tr-coachwrap{position:absolute;left:10px;right:10px;top:58px;z-index:6}
@keyframes trpop{from{transform:scale(.88);opacity:0}}
.tr-bot{position:relative;z-index:3;min-height:76px;padding:10px 12px 14px;display:flex;align-items:center;justify-content:center;gap:8px}
.tr-press{display:flex;align-items:center;gap:8px;color:#c3d2ee;font-weight:800;font-size:16px}
.tr .tr-btn{position:relative;min-height:52px;border-radius:16px;border:0;background:#ffc857;color:#1a1305;font-weight:900;font-size:18px;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 20px;width:100%}
.tr .tr-btn.ghost{background:#13233d;color:#eef4ff;border:1px solid #ffffff44}
.tr .tr-btn.exit{min-height:56px;font-size:20px;animation:trpop .25s ease}
.tr-dwell{position:absolute;left:12px;right:12px;bottom:5px;height:6px;border-radius:3px;background:#1a130533;overflow:hidden}
.tr-dwell i{display:block;height:100%;background:#1a1305;transform-origin:left}
.tr .tr-btn.exit.hurry{animation:trhurry .25s ease-in-out infinite}
.tr .tr-btn.exit.hurry .tr-dwell i{background:#d8232f}
@keyframes trhurry{50%{box-shadow:0 0 0 7px #d8232f99}}
.tr-main{flex:1;position:relative;z-index:2;display:flex;flex-direction:column;justify-content:flex-end;padding:8px 16px 18px;gap:12px}
.tr-main.center{justify-content:center}
.tr-main.cover{padding-bottom:64px}
.tr-title{margin:0;text-align:center;font-size:36px;font-weight:900;letter-spacing:-1px;text-shadow:0 3px 12px #000}
.tr-line{margin:0;text-align:center;font-weight:800;font-size:18px;line-height:1.35;text-shadow:0 2px 8px #000a}
.tr-care{margin:0;text-align:center;font-size:14px;color:#d6e2fa;text-shadow:0 2px 8px #000a}
.tr-badges{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.tr-badges>span{display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:0 12px;border-radius:999px;background:#0a111dcc;border:1px solid #ffffff33;font-weight:800;font-size:15px}
.tr-ticket{position:relative;border-radius:18px;overflow:hidden;background:#16233a center/cover no-repeat;min-height:46dvh;display:flex;flex-direction:column;justify-content:flex-end;gap:10px;padding:16px;box-shadow:0 8px 30px #000a;border:1px solid #ffc85766}
.tr-ticket:before{content:'';position:absolute;inset:0;background:linear-gradient(#0a111d55,#0a111d00 30%,#0a111dee 75%)}
.tr-ticket>*{position:relative}
.tr-ticket .ln{align-self:flex-start;display:flex;align-items:center;gap:6px;font-weight:900;font-size:16px;background:#0a111dcc;border:1px solid #ffffff33;border-radius:999px;padding:5px 12px}
.tr-ticket .to{display:flex;align-items:center;justify-content:center;gap:8px;color:#ffc857;font-size:34px;font-weight:900;text-shadow:0 2px 10px #000}
.tr-ticket .dots{display:flex;justify-content:center;align-items:center;gap:6px}
.tr-ticket .dots i{width:14px;height:14px;border-radius:50%;background:#c3d2ee}
.tr-ticket .dots i.pass{background:none;border:2px dashed #c3d2ee}
.tr-ticket .dots i.after{background:#ffffff22}
.tr-ticket .dots i.dest{width:22px;height:22px;background:#ffc857;box-shadow:0 0 0 4px #ffc85755}
.tr-ticket .cnt{text-align:center;font-weight:800;font-size:16px;color:#e6eeff}
.tr-hero{position:relative;border-radius:18px;overflow:hidden;aspect-ratio:3/4;max-height:46dvh;width:100%;margin:0 auto;background:#16233a center/cover no-repeat;display:grid;place-items:center;align-content:center;gap:10px}
.tr-hero .big{width:84px;height:84px;border-radius:50%;display:grid;place-items:center;background:#0a111dcc;border:3px solid #7dffb0;color:#7dffb0}
.tr-hero.miss .big,.tr-hero.early .big{border-color:#ff7a7a;color:#ff9a9a}
.tr-hero.close .big{border-color:#ffc857;color:#ffc857}
.tr-stars{display:inline-flex;gap:3px;color:#ffc857;filter:drop-shadow(0 2px 6px #000)}
.tr-card-res{display:flex;flex-direction:column;justify-content:space-between;align-items:stretch;padding:12px;max-height:56dvh;box-shadow:0 8px 30px #000a;border:1px solid #ffc85766}
.tr-card-res:before{content:'';position:absolute;inset:0;background:linear-gradient(#0a111d66,#0a111d00 35%,#0a111d00 40%,#0a111dee 78%)}
.tr-card-res>*{position:relative}
.tr-card-res .day{align-self:flex-start;font-size:14px;font-weight:800;background:#0a111dcc;border:1px solid #ffffff33;border-radius:999px;padding:4px 12px}
.tr-card-res .tot{align-self:center;display:flex;align-items:center;gap:6px;color:#ffc857;filter:drop-shadow(0 2px 8px #000)}
.tr-card-res .tot b{font-size:48px;font-weight:900;line-height:1}
.tr-card-res .tot i{font-style:normal;font-size:20px;font-weight:800;color:#fff}
.tr-card-res .sum{align-self:center;display:flex;align-items:center;gap:6px;font-weight:900;font-size:20px;color:#cfe0ff;text-shadow:0 2px 8px #000}
.tr-card-res .rows{display:flex;flex-direction:column;gap:6px}
.tr-card-res .r{display:grid;grid-template-columns:28px 1fr 28px auto auto;align-items:center;gap:8px;font-weight:800;font-size:16px;background:#0a111dcc;border-radius:12px;padding:6px 10px;min-height:40px}
.tr-card-res .r .p{display:inline-flex;align-items:center;gap:3px;color:#cfe0ff}
.tr-card-res .r .ok{color:#7dffb0}.tr-card-res .r .bad{color:#ff9a9a}
.tr-row{display:flex;gap:8px}
.tr-row .tr-btn{flex:1;padding:0 8px;font-size:16px}
/* 가로 휴대폰: 판은 왼쪽 글 · 오른쪽 장면 2단, 노선 표 · 노선 결과 · 하루 결과는 사진(왼쪽) + 단추(오른쪽) 2단 — 예전엔 아래 단추가 화면 밖이라 끌어 올려야 했다(640x360 세로 507px) */
@media (orientation:landscape) and (max-height:520px){
.tr{max-width:none}
.tr.play{display:grid;grid-template-columns:320px minmax(0,1fr);grid-template-rows:auto auto auto auto 1fr;column-gap:12px;height:100dvh}
.tr.play>.tr-top,.tr.play>.tr-route,.tr.play>.tr-dest,.tr.play>.tr-ann,.tr.play>.tr-bot{grid-column:1}
.tr.play>.tr-scene{grid-column:2;grid-row:1/-1;margin:8px 12px 8px 0;min-height:0}
.tr.play>.tr-bot{align-self:end}
.tr.play>.tr-dest{justify-self:center}
.tr:not(.play) .tr-main{max-width:480px;width:100%;margin:0 auto}
.tr-ticket,.tr-hero{max-height:62dvh;min-height:0}
.tr:not(.play) .tr-main.center{max-width:760px;flex:none;height:calc(100dvh - 58px);flex-flow:column wrap;align-content:center;column-gap:16px;padding:4px 16px 12px}
.tr:not(.play) .tr-main.center>*{width:min(340px,calc(50% - 8px))}
.tr:not(.play) .tr-main.center>:first-child{flex:0 0 100%;max-height:none;min-height:0;aspect-ratio:auto}
.tr-card-res .r{min-height:36px;padding:4px 10px}
}
@media (prefers-reduced-motion:reduce){.tr *{animation:none!important;transition:none!important}}
`

function Stars({ n, size = 22 }) {
  return <span className="tr-stars" aria-label={`별 ${n}개`}>{[0, 1, 2].map((i) => <Star key={i} size={size} strokeWidth={2} fill={i < n ? 'currentColor' : 'none'} />)}</span>
}

function useMusic() {
  const au = useRef(null)
  const seat = useRef(null)
  const [on, setOn] = useState(() => loadMusic())
  const play = () => {
    try {
      if (!au.current) { au.current = new Audio('/train/music/ride.mp3'); au.current.loop = true; au.current.volume = 0.3 }
      if (on) au.current.play().catch(() => {})
    } catch { /* 소리 없음 */ }
  }
  const toggle = () => {
    const next = !on
    setOn(next)
    saveMusic(next)
    try {
      if (next && !au.current) { au.current = new Audio('/train/music/ride.mp3'); au.current.loop = true; au.current.volume = 0.3 }
      if (au.current) { if (next) au.current.play().catch(() => {}); else au.current.pause() }
      if (!next && seat.current) seat.current.pause()
    } catch { /* 소리 없음 */ }
  }
  // 눈을 감으면 음악이 멀어진다
  const duck = (shut) => { try { if (au.current) au.current.volume = shut ? 0.1 : 0.3 } catch { /* 소리 없음 */ } }
  const sit = () => {
    try {
      if (!on) return
      au.current?.pause()
      if (!seat.current) { seat.current = new Audio('/train/music/seat.mp3'); seat.current.volume = 0.4 }
      seat.current.currentTime = 0
      seat.current.play().catch(() => {})
    } catch { /* 소리 없음 */ }
  }
  const back = () => { try { seat.current?.pause(); if (on) { duck(false); au.current?.play().catch(() => {}) } } catch { /* 소리 없음 */ } }
  // 화면을 숨기면(다른 앱 · 다른 탭) 멈추고, 돌아오면 멈췄던 것만 다시 튼다
  const paused = useRef([])
  const hold = () => { try { paused.current = [au.current, seat.current].filter((a) => a && !a.paused); paused.current.forEach((a) => a.pause()) } catch { /* 소리 없음 */ } }
  const resume = () => { try { paused.current.forEach((a) => a.play().catch(() => {})); paused.current = [] } catch { /* 소리 없음 */ } }
  useEffect(() => () => { try { au.current?.pause(); seat.current?.pause() } catch { /* 소리 없음 */ } }, [])
  return { on, play, toggle, duck, sit, back, hold, resume }
}

// 노선도: 역 점 · 지나는 역(점선) · 내릴 역(깃발) · 열차. 눈을 감으면 사라지고, 눈 뜨고 0.6초 지나야 또렷하다
function Route({ ride, v }) {
  const N = ride.stations.length - 1
  const at = (k) => `${(k / N) * 100}%`
  const clear = v.route
  // 내릴 역이 다가온다(한 역 남음 · 다음이 내 역): 깃발 · 남은 역 수가 붉게 뛴다 — 눈 뜨고 있을 때만 보인다(노선도와 같이)
  const soon = v.left >= 0 && v.left <= 1 && !(v.doors && v.mine) ? 'soon' : ''
  return (
    <>
      <div className="tr-route" style={{ opacity: 0.05 + 0.95 * clear }} aria-hidden="true">
        <span className="rail"><i style={{ width: at(Math.min(N, v.pos)) }} /></span>
        {ride.stations.map((_, k) => (
          <span key={k} className={`d ${k <= v.pos ? 'past' : ''} ${ride.pass.includes(k) ? 'pass' : ''} ${k === ride.dest ? `dest ${soon}` : ''}`} style={{ left: at(k) }}>
            {k === ride.dest ? <Flag size={14} strokeWidth={2.8} fill="currentColor" /> : null}
          </span>
        ))}
        <span className="train" style={{ left: at(Math.min(N, v.pos)) }}><TrainFront size={18} strokeWidth={2.5} /></span>
      </div>
      <div className={`tr-dest ${soon}`} style={{ opacity: 0.05 + 0.95 * clear }} aria-label={clear >= 1 ? `내릴 역 ${ride.stations[ride.dest]}, ${Math.max(0, v.left)}역 남음` : undefined}>
        <Flag size={18} strokeWidth={2.6} color="#ffc857" />{ride.stations[ride.dest]}
        <span className="n">{v.left > 0 ? v.left : <DoorOpen size={16} strokeWidth={2.6} />}</span>
      </div>
    </>
  )
}

// 방송 띠: 달리는 중 · 방송 · 문 열림 · 통과. 눈을 감으면 글자가 흐리다 (얕게 잘 때는 역 이름 첫 글자만 읽힌다)
function Ann({ ride, v, closed, depth, say }) {
  const bl = closed ? 'bl' : ''
  const name = v.name
  const first = closed && depth <= 1 ? '' : 'bl'
  // 역 이름 조각 — 부품(const Name = () => ...)으로 만들면 그릴 때마다(초당 60번) 새 부품이라 React 가 지우고 다시 붙인다: 흐림 전환이 안 먹고 읽어 주기(aria-live)가 되풀이됨 (11/25 전체 시험)
  const nameEl = closed ? <b><span>{name.slice(0, 1)}</span><span className={first}>{name.slice(1)}</span></b> : <b>{name}</b>
  let body
  if (v.kind === 'pass') body = <><FastForward size={20} strokeWidth={2.5} /><span className={bl}><b>{name}</b> 통과</span></>
  else if (v.doors) body = <><DoorOpen size={20} strokeWidth={2.5} />{nameEl}</>
  else if (v.annOn) { const [a, , b] = say.ann(name); body = <><Megaphone size={20} strokeWidth={2.5} /><span className={bl}>{a}</span>{nameEl}<span className={bl}>{b}</span></> }
  else body = <span className="soft" role="img" aria-label={ride.name}><TrainFront size={22} strokeWidth={2.5} /></span>   // 방송 전: 아이콘만 (노선 이름은 위 칩에 이미 있다 — 글 한 줄 줄이기)
  return <div className={`tr-ann ${v.annOn || v.kind === 'pass' ? 'on' : ''}`} aria-live="polite">{body}</div>
}

// 달 · 졸음 고리(A/B b) · 꿀잠 숫자 · 깊이 막대
function Hud({ pts, depth, nod, ring }) {
  const C = 2 * Math.PI * 16
  return (
    <div className="tr-hud" aria-label={`꿀잠 ${pts}`}>
      <span className="tr-moon">
        {ring && (
          <svg className="ring" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
            <circle cx="18" cy="18" r="16" fill="none" stroke="#ffffff22" strokeWidth="3" />
            <circle cx="18" cy="18" r="16" fill="none" stroke={nod >= 0.75 ? '#ff7a7a' : '#cfe0ff'} strokeWidth="3" strokeDasharray={`${C * nod} ${C}`} strokeLinecap="round" />
          </svg>
        )}
        <Moon size={20} strokeWidth={2.4} fill={depth ? 'currentColor' : 'none'} />
      </span>
      {pts}
      <span className="tr-depth" aria-hidden="true">{[1, 2, 3].map((d) => <i key={d} className={depth >= d ? 'on' : ''} />)}</span>
    </div>
  )
}

export default function Proto({ sub, pace = 1, arm, voicePack = null }) {
  const daily = CODE_RE.test(sub || '') ? sub : todayCode()
  const [code, setCode] = useState(daily)
  const rides = useMemo(() => Array.from({ length: LINES }, (_, i) => generateRide(code, i)), [code])
  // 말 자리(voice.js): 방송 문구 · 꿈 한 줄 · 꾸벅 한마디. 지금은 규칙 문장 — AI 말 묶음을 받으면 voicePack 으로 끼운다(판정은 엔진 그대로)
  const say = useMemo(() => makeVoice(voicePack), [voicePack])
  // A/B: 기기마다 갈래 하나 (a = 기울기만 · b = 달 둘레 졸음 고리도). arm 을 주면 그 갈래로 (화면 확인용)
  const ab = useMemo(() => (ARMS.includes(arm) ? arm : armOf(getPlayerId())), [arm])
  const ring = ab === 'b' || reduced()
  const mus = useMusic()
  const [phase, setPhase] = useState('cover')   // cover · intro · ride · out · end · final
  useRunGuard(phase !== 'cover' && phase !== 'final')
  // 표지 · 소개에도 판과 같은 열차 곡(ride.mp3) — 첫 터치에 시작, 꺼 둔 사람에게는 안 난다
  useFirstTouch(phase === 'cover' || phase === 'intro', mus.play)
  const [li, setLi] = useState(0)
  const [results, setResults] = useState([])
  const [, setFrame] = useState(0)
  const [lesson, setLesson] = useState(null)
  const [note, setNote] = useState('')
  const [best, setBest] = useState(() => loadBest())
  const [prevBest, setPrevBest] = useState(0)   // 이번 하루를 끝내기 전 최고 — 넘으면 결과 카드에 '최고 기록'
  const [away, setAway] = useState(hidden)
  const sim = useRef(initState())
  const holdRef = useRef(false)
  const tapRef = useRef({ sit: false, exit: false, ph: null })   // 앉기 · 내릴게요 누름 — 눈꺼풀이 다 뜰 때까지 들고 있다(engine.js keepTap)
  const keyRef = useRef({ seat: false, exit: false })   // 엔터가 누를 수 있는 것 (빈자리 · 내릴게요 단추가 보이나) — 그릴 때마다 갈아 끼운다
  const fx = useRef({ bumpAt: -1e9, joltAt: -1e9, passAt: -1e9, passN: 0, loss: 0, bumpN: 0, dreamN: 0, lostAt: -1e9, lostSpot: -1, faces: [], nextFace: 3, upSpot: -1, dozes: 0, openAt: 0, depth: 0, multAt: -1e9, multD: 0, warned: false })
  const seen = useRef(new Set(loadSeen()))
  const t0 = useRef(0)
  const tapped = useRef(false)
  const run = useRef('0')
  const lessonTimer = useRef(null)
  useEffect(() => () => clearTimeout(lessonTimer.current), [])

  const ride = rides[li]
  const s = sim.current
  const v = view(ride, s)
  // 안내(코치): 첫 노선만. 상태 이름은 tutorial.js 머리 주석 참고
  const coachState = phase !== 'ride' || li !== 0 ? 'off' : v.seat && !s.seated ? 'seat' : v.doors && v.mine ? 'mystop' : 'ride'
  const coachStore = useMemo(() => trainCoachStore({
    has: (k) => seen.current.has(k),
    add: (k) => { seen.current.add(k); saveSeen(seen.current) },
    clear: () => { seen.current.clear(); saveSeen(seen.current) },
  }), [])
  const coach = useCoach(TUTORIAL, { state: coachState, store: coachStore })
  const pausedRef = useRef(false)
  pausedRef.current = !!coach.paused && phase === 'ride'
  useEffect(() => { if (coachState === 'mystop') coach.emit('mystop') }, [coachState]) // eslint-disable-line react-hooks/exhaustive-deps

  const showLesson = (key) => {
    if (seen.current.has(key) || !LESSONS[key]) return
    seen.current.add(key)
    saveSeen(seen.current)
    setLesson(key)
    clearTimeout(lessonTimer.current)
    lessonTimer.current = setTimeout(() => setLesson(null), 2600)
  }

  // 화면 숨김(다른 앱 · 다른 탭 · 화면 꺼짐): 열차를 멈추고 음악도 멈춘다. 돌아오면 그 자리부터 (누르던 손은 뗀 것으로)
  const musRef = useRef(mus)
  musRef.current = mus
  useEffect(() => {
    const on = () => {
      const h = hidden()
      setAway(h)
      holdRef.current = false
      if (h) musRef.current.hold()
      else musRef.current.resume()
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  // 서버 지표: 열기 · 시작 · 클리어(account/xp.js 가 보냄) · 공유 + 판 흐름 이름(ab50_* · ab51_*) — metrics.js · 개인정보 없음
  useEffect(() => { track('train', 'open') }, [])
  useEffect(() => {
    setSender((label) => track('train', 'ab', { label }))
    setArm(ab)
    recordGo('cover')
    return () => { setSender(null); setArm('') }
  }, [ab])

  // 일어난 일에 따라 소리 · 짚기 · 안내 · 연출 (봇이 보는 것과 같은 사건)
  function onEvents(evs, st) {
    const f = fx.current
    const now = performance.now()
    for (const e of evs) {
      if (e === 'close') {
        coach.emit('doze')
        mus.duck(true)
        sleepSound()
        buzz(12)
        f.dozes++
        f.dreamN++
        f.warned = false
        if (!st.seated) showLesson('stand')
        firstTap()
      } else if (e === 'open') { mus.duck(false); f.openAt = now }
      else if (e === 'ann') chimeSound()
      else if (e === 'arrive') { doorSound(); if (st.closed) showLesson('door') }
      else if (e === 'pass') { whooshSound(); f.passAt = now; f.passN++; showLesson('pass') }
      else if (e === 'depart') rideSound(2.2)
      else if (e === 'seat') { dingSound(true); f.upSpot = ride.phases[st.ph]?.seat?.spot ?? -1 }
      else if (e === 'sit') { coach.emit('sit'); buzz(20); firstTap() }
      else if (e === 'seatLost') {
        f.lostAt = now
        f.lostSpot = f.upSpot
        if (f.upSpot >= 0) { f.faces[f.upSpot] = ride.faces[f.nextFace % ride.faces.length]; f.nextFace++ }
        f.upSpot = -1
        showLesson('seatlost')
      } else if (e === 'jolt') { bumpSound(false); f.joltAt = now }
      else if (e === 'wake') { mus.duck(false); f.openAt = now; showLesson('jolt') }
      else if (e === 'bump') { bumpSound(true); buzz(80); f.bumpAt = now; f.bumpN++; f.openAt = now; mus.duck(false); showLesson('bump') }
      else if (e === 'exit') { coach.emit('exit'); doorSound() }
      else if (e === 'miss') dingSound(false)
    }
    if (evs.includes('ann') && ride.phases[st.ph]?.k === ride.decoyAt && !st.closed) showLesson('decoy')
    if (st.closed && nodFrac(st) >= 0.5) showLesson('tilt')   // 처음 고개가 반쯤 기울 때 한 번
    // 깊어짐(2 · 3배): 숫자가 튀고 방울 소리 — '조금만 더' 의 보상을 바로 느끼게
    const d = st.closed ? depthOf(st.streak) : 0
    if (d > f.depth && d >= 2) { f.multAt = now; f.multD = d; deepSound(d) }
    f.depth = d
    // 고개가 많이 기울었다: 짧은 진동 한 번 (붉은 테두리 · 손바닥과 같이)
    if (st.closed && !f.warned && nodFrac(st) >= TILT_WARN[1]) { f.warned = true; buzz(25) }
  }
  function firstTap() {
    if (tapped.current || !t0.current) return
    tapped.current = true
    recordFirstTap(Date.now() - t0.current)
  }

  // 달리기: 실제 시간으로 엔진 한 틱씩 (50ms 넘으면 나눠서) · 안내가 기다리면 시간 멈춤
  const evRef = useRef(onEvents)
  evRef.current = onEvents
  const endRef = useRef(null)
  useEffect(() => {
    if (phase !== 'ride' || away) return undefined
    let raf = 0
    let last = performance.now()
    const R = rides[li]
    const loop = (now) => {
      let left = Math.min(100, Math.max(0, now - last)) / pace
      last = now
      let st = sim.current
      const evs = []
      const inp = { hold: holdRef.current, pause: pausedRef.current }
      // 누름은 받히거나 쓸모없어질 때까지 들고 간다 — 눈꺼풀이 덜 떴을 때 누른 것도 다 뜨는 순간 받힌다(keepTap)
      let tap = tapRef.current
      if (tap.exit && tap.ph == null) tap = { ...tap, ph: st.ph }   // 내릴게요를 누른 정차 칸
      do {
        const d = Math.min(TICK, left)
        const before = st.rest
        st = step(R, st, d, { ...inp, sit: tap.sit, exit: tap.exit })
        tap = keepTap(tap, st)
        if (st.ev.includes('bump')) fx.current.loss = Math.max(0, Math.round(before - st.rest))
        evs.push(...st.ev)
        left -= d
      } while (left > 0 && !st.done)
      tapRef.current = tap
      sim.current = st
      evRef.current(evs, st)
      setFrame((x) => (x + 1) % 1000000)
      if (st.done) { endRef.current(st); return }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [phase, away, li, rides, pace]) // eslint-disable-line react-hooks/exhaustive-deps

  // 누르기: 장면 어디든 꾹 = 졸기 (손을 떼면 깸) · 키보드는 스페이스(꾹) · 엔터(빈자리가 보이면 앉기, 아니면 내릴게요 단추가 보일 때 내리기)
  const down = (e) => {
    if (phase !== 'ride') return
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* 포인터 잡기 없음 */ }
    holdRef.current = true
  }
  const up = () => { holdRef.current = false }
  useEffect(() => {
    if (phase !== 'ride') return undefined
    const kd = (e) => {
      if (e.code === 'Space') { e.preventDefault(); holdRef.current = true }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); tapRef.current = enterTap(tapRef.current, keyRef.current) }
    }
    const ku = (e) => { if (e.code === 'Space') { e.preventDefault(); holdRef.current = false } }
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku) }
  }, [phase])

  function start() {
    mus.play()
    track('train', 'start')
    run.current = Date.now().toString(36)
    t0.current = Date.now()
    tapped.current = false
    setResults([])
    setLi(0)
    setPhase('intro')
  }
  function beginLine() {
    const R = rides[li]
    sim.current = initState()
    holdRef.current = false
    tapRef.current = { sit: false, exit: false, ph: null }
    fx.current = { ...fx.current, bumpAt: -1e9, joltAt: -1e9, passAt: -1e9, lostAt: -1e9, lostSpot: -1, loss: 0, faces: R.faces.slice(0, 3), nextFace: 3, upSpot: -1, openAt: performance.now(), depth: 0, multAt: -1e9, warned: false }
    setLesson(null)
    recordGo(`l${li + 1}`)
    mus.back()
    rideSound(2.4)
    setPhase('ride')
  }
  endRef.current = (st) => {
    holdRef.current = false
    mus.duck(false)
    setPhase('out')
    setTimeout(() => {
      const R = rides[li]
      const res = { outcome: st.outcome, rest: st.rest, bumps: st.bumps, sitAt: st.seated ? st.sitAt : 0, margin: st.margin, exitAt: st.exitAt }
      const stars = starsFor(res, R.par)
      const key = outcomeKey(res)
      const next = [...results, { ...res, stars, key }]
      setResults(next)
      recordLine(li, { key, stars, bumps: st.bumps, sitAt: res.sitAt })
      buzz(st.outcome === 'ok' ? [30, 40, 30] : 90)
      if (st.outcome === 'ok') mus.sit()
      if (next.length === LINES) {
        setPrevBest(loadBest())
        saveDay(code, next)
        setBest(loadBest())
        // 하루(노선 셋)를 끝냄 = 클리어: 홈 통합 점수 · 완주율 지표 (같은 판은 한 번 · 하루 상한은 서버가 정한다 · 로그인 안 했으면 기기에 모아 둠)
        exp.add('train', 'game_clear', `train:clear:${code}:${run.current}`)
      }
      setPhase('end')
    }, OUT_MS * pace)
  }
  function nextLine() {
    if (results.length >= LINES) { recordGo('final'); mus.back(); setPhase('final'); return }
    setLi(li + 1)
    setPhase('intro')
  }
  // 다시 타기: 판마다 새 노선 (오늘 날짜 + 번호 — 공유하면 받은 사람도 같은 노선)
  function again() {
    recordGo('again')
    setCode(`${todayCode()}-${Date.now().toString(36).slice(-6)}`)
    setResults([])
    setLi(0)
    run.current = Date.now().toString(36)
    mus.back()
    setPhase('intro')
  }

  const url = shareUrl(code)
  function copy(msg, ok) {
    const fin = () => { setNote(ok); setTimeout(() => setNote(''), 1800) }
    try { navigator.clipboard.writeText(msg).then(fin, () => window.prompt('복사해서 보내세요', msg)) } catch { window.prompt('복사해서 보내세요', msg) }
  }
  async function share() {
    track('train', 'share')
    const text = shareText(results)
    try {
      if (navigator.share) { await navigator.share({ text, url }); return }
    } catch { /* 취소 · 못 씀: 복사로 */ }
    copy(`${text} ${url}`, '복사했어요')
  }

  const inPlay = phase === 'ride' || phase === 'out'
  const now = typeof performance !== 'undefined' ? performance.now() : 0
  const f = fx.current
  const closed = inPlay && s.closed
  const nod = v.nod
  const tilt = closed ? 15 * Math.pow(nod, 1.6) : 0
  const lid = closed ? 34 + nod * 9 : 0
  const glowLvl = ride.glow ?? 1
  const doorGlow = v.doors ? (closed ? 0.85 * glowLvl : 0.5) : 0
  const bumpNow = now - f.bumpAt < 1300
  const joltNow = now - f.joltAt < 400
  const passNow = now - f.passAt < 800
  const lostNow = now - f.lostAt < 900
  const LineIcon = LINE_ICON[li] || TrainFront
  const last = results[results.length - 1]
  const totalStars = results.reduce((n, x) => n + x.stars, 0)
  const totalPts = results.reduce((n, x) => n + restPts(x.rest), 0)
  const coachStep = coach.view && coach.view.kind === 'step'
  const L = lesson && LESSONS[lesson]
  const LI = L ? LESSON_ICON[L.icon] || Eye : null
  // 내릴게요 단추: 눈 뜨고 문이 열렸을 때. 첫 노선 안내 중에는 내릴 역에서만 (처음 온 사람이 첫 역에서 잘못 내리지 않게)
  const showExit = phase === 'ride' && v.doors && !s.closed && !(coach.active && li === 0 && !v.mine)
  keyRef.current = { seat: phase === 'ride' && v.seat && !s.seated, exit: showExit }
  // 꾹 안내(누르는 손 + 차오르는 고리 + 화면이 어두워지는 시늉): 첫 두 번 졸 때까지 · 그 뒤엔 눈 뜨고 5초 가만있으면 다시. 자리 · 문 · 내릴 역 근처 · 안내 줄이 뜬 때는 안 띄운다
  const holdCue = phase === 'ride' && !closed && !holdRef.current && !v.seat && !v.doors && v.left >= HOLD_CUE.near && !coachStep
    && (f.dozes < HOLD_CUE.dozes || now - f.openAt > HOLD_CUE.idle)
  // 누르고 있는데 못 잔다(꾸벅 · 덜컹으로 깸): 한 번 떼었다 다시 눌러야 — 멈칫하던 자리 (처음 온 사람 흉내 11/25)
  const relock = phase === 'ride' && holdRef.current && s.needRelease && !closed
  const danger = closed && nod >= TILT_WARN[0] ? Math.min(1, (nod - TILT_WARN[0]) / (1 - TILT_WARN[0])) : 0
  const multNow = now - f.multAt < 1100
  const tips = phase === 'end' && last ? lineTips(last, ride.par) : null
  const newBest = phase === 'final' && prevBest > 0 && totalPts > prevBest
  const bg = phase === 'cover' || phase === 'intro' ? 'url(/train/img/cover.webp)' : 'url(/train/img/seats.webp)'

  return (
    <div className={`tr ${inPlay ? 'play' : ''}`}>
      <style>{CSS}</style>
      <div className={`tr-bg ${phase === 'cover' ? '' : 'dim'}`} style={{ backgroundImage: bg }} />
      <div className="tr-top">
        <div className="tr-chip">
          {phase === 'cover' ? <><TrainFront size={20} strokeWidth={2.5} />{dayLabel(code)}</>
            : phase === 'final' ? <><Moon size={20} strokeWidth={2.5} />오늘</>
              : <><LineIcon size={20} strokeWidth={2.5} />{LINE_NAMES[li]}<i>{li + 1} / {LINES}</i></>}
        </div>
        {phase === 'cover' ? <HelpButton onClick={coach.replay} theme="dark" className="tr-help" /> : null}
        <button type="button" className="tr-mus" aria-label="음악" onClick={mus.toggle}>{mus.on ? <Music size={22} strokeWidth={2} /> : <VolumeX size={22} strokeWidth={2} />}</button>
      </div>

      {phase === 'cover' && (
        <div className="tr-main cover">
          <h1 className="tr-title">내릴게요</h1>
          <p className="tr-line">꾹 누르면 졸고, 내릴 역에서 내린다</p>
          {best > 0 && <div className="tr-badges"><span><Moon size={18} strokeWidth={2.5} />최고 {best}</span></div>}
          <button type="button" className="tr-btn" onClick={start}><DoorOpen size={24} strokeWidth={2.5} />타기</button>
          <p className="tr-care">배려석은 비워 두세요.</p>
        </div>
      )}

      {phase === 'intro' && (
        <div className="tr-main center">
          <div className="tr-ticket" style={{ backgroundImage: 'url(/train/img/cover.webp)' }}>
            <span className="ln"><LineIcon size={18} strokeWidth={2.5} />{ride.name}</span>
            <span className="to"><Flag size={30} strokeWidth={2.6} fill="currentColor" />{ride.stations[ride.dest]}</span>
            <span className="dots" aria-hidden="true">
              {ride.stations.map((_, k) => (k === 0 ? null : <i key={k} className={k === ride.dest ? 'dest' : k > ride.dest ? 'after' : ride.pass.includes(k) ? 'pass' : ''} />))}
            </span>
            <span className="cnt">{ride.dest}번째 역</span>
            {/* 배지는 이 노선에만 있는 것(통과 · 비슷한 이름)만 — 늘 같은 '서서 출발'은 뺐다(글 줄이기) */}
            <span className="tr-badges">
              {ride.pass.length > 0 && <span><FastForward size={18} strokeWidth={2.5} />통과 {ride.pass.length}</span>}
              {ride.decoyAt > 0 && <span><Megaphone size={18} strokeWidth={2.5} />비슷한 이름</span>}
            </span>
          </div>
          <button type="button" className="tr-btn" onClick={beginLine}><TrainFront size={22} strokeWidth={2.5} />출발</button>
        </div>
      )}

      {inPlay && (
        <>
          <Route ride={ride} v={v} />
          <Ann ride={ride} v={v} closed={closed} depth={v.depth} say={say} />
          <div className={`tr-scene ${bumpNow ? 'bump' : ''} ${joltNow && !bumpNow ? 'jolt' : ''}`} data-onb="doze" role="button" tabIndex={0}
            aria-label={closed ? '조는 중. 손을 떼면 깬다' : '꾹 누르고 있으면 존다'}
            onPointerDown={down} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}>
            <div className={`tr-world ${v.kind === 'run' && phase === 'ride' ? 'ride' : ''} ${closed && nod >= 0.8 ? 'wob' : ''}`}
              style={{ transform: `rotate(${tilt}deg) translateY(${nod * nod * 5}%)`, filter: closed ? 'blur(3px) brightness(.42)' : 'none' }}>
              {s.seated
                ? <div className="ph" style={{ backgroundImage: 'url(/train/img/cover.webp)' }} />
                : (
                  <>
                    <div className="ph stand" style={{ backgroundImage: 'url(/train/img/seats.webp)' }} />
                    <div className="tr-faces">
                      {[0, 1, 2].map((j) => {
                        const open = v.seat && j === f.upSpot
                        const face = f.faces[j] || ride.faces[j]
                        const cls = `${open ? 'open up' : ''} ${lostNow && j === f.lostSpot ? 'lost new' : ''}`
                        return open ? (
                          <button key={j} type="button" className={`tr-face ${cls}`} data-onb="seat" aria-label="빈자리 앉기"
                            onPointerDown={(e) => e.stopPropagation()} onClick={() => { tapRef.current = { ...tapRef.current, sit: true } }}>
                            <span className="seat" style={{ backgroundPosition: `${[22, 50, 78][j]}% 78%` }}><span><Armchair size={26} strokeWidth={2.4} />앉기</span></span>
                            <img src={`/train/img/p_${face}.webp`} alt="" />
                            {coach.at('seat') && <CoachFinger style={{ left: '50%', top: '60%' }} />}
                          </button>
                        ) : (
                          <span key={`${j}-${face}`} className={`tr-face ${cls}`}><img src={`/train/img/p_${face}.webp`} alt="" /></span>
                        )
                      })}
                    </div>
                  </>
                )}
            </div>
            <span className="tr-glow l" style={{ opacity: doorGlow }} />
            <span className="tr-glow r" style={{ opacity: doorGlow }} />
            {passNow && <span key={f.passN} className="tr-streak" style={{ opacity: closed ? glowLvl : 0.8 }} />}
            {closed && v.seat && <span className="tr-seatglow" style={{ opacity: 0.7 * glowLvl }} />}
            <span className="tr-lid t" style={{ height: `${lid}%`, transitionDuration: `${closed ? 180 : ride.groggy}ms` }} />
            <span className="tr-lid b" style={{ height: `${lid}%`, transitionDuration: `${closed ? 180 : ride.groggy}ms` }} />
            {danger > 0 && <span className="tr-danger" style={{ opacity: 0.25 + 0.75 * danger }} aria-hidden="true" />}
            {closed && nod >= TILT_WARN[1] && <span className="tr-letgo" aria-hidden="true"><Palm size={46} strokeWidth={2.4} /></span>}
            {holdCue && (
              <span className="tr-holdcue" aria-hidden="true">
                <span className="rg" />
                <svg className="fill" viewBox="0 0 104 104" width="104" height="104"><circle cx="52" cy="52" r="48" fill="none" stroke="#cfe0ff" strokeWidth="5" strokeLinecap="round" /></svg>
                <CoachFinger className="tr-cuefinger" style={{ left: '50%', top: '34%' }} />
              </span>
            )}
            <Hud pts={restPts(s.rest)} depth={v.depth} nod={nod} ring={ring} />
            {multNow && closed && <span key={`m${f.multAt}`} className="tr-mult" aria-hidden="true">x{f.multD}</span>}
            <div className="tr-state" aria-hidden="true">
              <span>{s.seated ? <Armchair size={18} strokeWidth={2.5} /> : <PersonStanding size={18} strokeWidth={2.5} />}</span>
              {s.bumps > 0 && <span><Frown size={18} strokeWidth={2.5} />{s.bumps}</span>}
            </div>
            {bumpNow && f.loss > 0 && <span key={`l${f.bumpN}`} className="tr-loss">-{f.loss}</span>}
            {closed && v.depth === 3 && <p className="tr-dream" aria-hidden="true">{say.dream(ride.dream, f.dreamN)}</p>}
            {bumpNow && (
              <div key={`n${f.bumpN}`} className="tr-nb" aria-hidden="true">
                <img src={`/train/img/p_${ride.faces[(f.bumpN + 5) % ride.faces.length]}.webp`} alt="" />
                <span><Frown size={14} strokeWidth={2.5} />{say.bump(f.bumpN)}</span>
              </div>
            )}
            {coach.at('doze') && !closed && <CoachFinger style={{ left: '50%', top: '42%' }} />}
            {coachStep && phase === 'ride' ? (
              <div className="tr-coachwrap" onPointerDown={(e) => e.stopPropagation()}><CoachLine coach={coach} theme="dark" /></div>
            ) : L ? (
              <div className="tr-hint" role="status"><LI size={20} strokeWidth={2.5} />{L.line}</div>
            ) : null}
          </div>
          <div className="tr-bot">
            {showExit ? (
              <button type="button" className={`tr-btn exit ${v.dwellLeft <= CLOSE_CALL ? 'hurry' : ''}`} data-onb="exit" onClick={() => { tapRef.current = { ...tapRef.current, exit: true } }}>
                <DoorOpen size={24} strokeWidth={2.6} />내릴게요
                {coach.at('exit') && <CoachFinger style={{ left: '50%', top: '10%' }} />}
                <span className="tr-dwell" aria-hidden="true"><i style={{ transform: `scaleX(${v.dwell ? v.dwellLeft / v.dwell : 0})` }} /></span>
              </button>
            ) : phase === 'out' ? (
              <p className="tr-line">{s.outcome === 'ok' && s.margin <= CLOSE_CALL ? <><Zap size={20} strokeWidth={2.6} /> 아슬아슬</> : s.outcome === 'ok' ? <><Check size={20} strokeWidth={2.6} /> 내렸다</> : s.outcome === 'miss' ? '문이 닫혔다' : '여기가 아니었다'}</p>
            ) : relock ? (
              <span className="tr-press warn" role="status"><Palm size={22} strokeWidth={2.4} />손 떼고 다시 꾹</span>
            ) : closed && nod >= TILT_WARN[1] && li === 0 ? (
              <span className="tr-press warn" role="status"><Palm size={22} strokeWidth={2.4} />손 떼기</span>
            ) : f.dozes < HOLD_CUE.dozes && !closed && !coachStep && !v.seat ? (
              // 안내 줄(자리 났다 눌러서 앉기 · 꾹 누르고 있으면 존다)이나 빈자리가 떠 있을 때는 빼서 한 화면에 할 일 하나만 (11/25 전체 시험 — 자리 안내와 '꾹' 이 같이 보였다)
              <span className="tr-press"><Pointer size={20} strokeWidth={2.4} />꾹 누르고 있으면 졸기</span>
            ) : null}
          </div>
        </>
      )}

      {phase === 'end' && last && (
        <div className="tr-main center">
          <div className={`tr-hero ${last.key}`} style={{ backgroundImage: last.outcome === 'ok' ? 'url(/train/img/cover.webp)' : 'url(/train/img/seats.webp)' }}>
            <span className="big">{last.outcome === 'ok' ? <DoorOpen size={44} strokeWidth={2.4} /> : last.outcome === 'miss' ? <FastForward size={44} strokeWidth={2.4} /> : <X size={44} strokeWidth={2.6} />}</span>
            <Stars n={last.stars} size={40} />
          </div>
          <p className="tr-line">{last.outcome === 'early' ? `${ride.dest - last.exitAt}역 ${END_TEXT.early}` : END_TEXT[last.key]}</p>
          <div className="tr-badges">
            <span><Moon size={18} strokeWidth={2.5} />꿀잠 {restPts(last.rest)}</span>
            <span aria-label={`별 셋 꿀잠 ${Math.ceil(ride.par * STAR_AT[1])}`}><Stars n={3} size={13} />{Math.ceil(ride.par * STAR_AT[1])}</span>
            {last.bumps > 0 && <span aria-label={`꾸벅 ${last.bumps}번`}><Frown size={18} strokeWidth={2.5} />{last.bumps}</span>}
          </div>
          {/* 잘한 것 하나 · 다음에 할 것 하나 (아이콘 + 몇 글자) */}
          {tips && (tips.good || tips.next) && (
            <div className="tr-tips">
              {tips.good && (() => { const I = TIP_ICON[tips.good.icon] || Check; return <span className="good"><I size={18} strokeWidth={2.6} />{tips.good.text}</span> })()}
              {tips.next && (() => { const I = TIP_ICON[tips.next.icon] || Lightbulb; return <span className="next"><I size={18} strokeWidth={2.6} />{tips.next.text}</span> })()}
            </div>
          )}
          <button type="button" className="tr-btn" onClick={nextLine}>{results.length >= LINES ? '결과' : '다음 노선'}<ArrowRight size={22} strokeWidth={2.5} /></button>
        </div>
      )}

      {phase === 'final' && (
        <div className="tr-main center">
          {/* 결과 카드: 사진 위에 별 합계 · 꿀잠 합계 · 노선 셋 (글은 숫자뿐) */}
          <div className="tr-hero tr-card-res" style={{ backgroundImage: 'url(/train/img/cover.webp)' }} role="img"
            aria-label={`${dayLabel(code)} 별 ${totalStars}개 / ${LINES * 3}개, 꿀잠 ${totalPts}. ${results.map((x, i) => `${LINE_NAMES[i]} ${END_TEXT[x.key]}`).join(', ')}`}>
            <span className="day">{dayLabel(code)}{isDaily(code) ? '' : ' · 새 노선'}</span>
            {newBest && <span className="newbest"><Trophy size={18} strokeWidth={2.6} />최고 기록</span>}
            <span className="tot"><Star size={40} strokeWidth={2} fill="currentColor" /><b>{totalStars}</b><i>/ {LINES * 3}</i></span>
            <span className="sum"><Moon size={22} strokeWidth={2.5} fill="currentColor" />꿀잠 {totalPts}</span>
            <span className="rows">
              {results.map((x, i) => {
                const I = LINE_ICON[i] || TrainFront
                return (
                  <span key={i} className="r">
                    <I size={20} strokeWidth={2.5} />
                    <span>{LINE_NAMES[i]}</span>
                    <span className={x.outcome === 'ok' ? 'ok' : 'bad'}>{x.key === 'close' ? <Zap size={20} strokeWidth={2.5} aria-label="아슬아슬" /> : x.outcome === 'ok' ? <DoorOpen size={20} strokeWidth={2.5} /> : x.outcome === 'miss' ? <FastForward size={20} strokeWidth={2.5} /> : <X size={20} strokeWidth={2.5} />}</span>
                    <span className="p"><Moon size={14} strokeWidth={2.5} />{restPts(x.rest)}</span>
                    <Stars n={x.stars} size={16} />
                  </span>
                )
              })}
            </span>
          </div>
          <div className="tr-row">
            <button type="button" className="tr-btn" data-act="share" onClick={share}>{note ? <Check size={22} strokeWidth={2.5} /> : <Share2 size={22} strokeWidth={2.5} />}{note || '공유'}</button>
            <button type="button" className="tr-btn ghost" onClick={again}><RotateCcw size={22} strokeWidth={2.5} />새 노선</button>
          </div>
          <MoreGames game="train" />
        </div>
      )}
    </div>
  )
}
