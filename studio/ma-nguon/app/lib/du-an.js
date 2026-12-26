// Danh sach du an da luu (app\du-an\*.json) cho man hinh Du an kieu CapCut.
// node du-an.js list <thu-muc>  -> [{id, name, updated, dur, thumb, clips}] moi nhat truoc
const fs = require('fs');
const path = require('path');
const DungVideo = require('./dung-video.js');

function summary(file) {
  const id = path.basename(file, '.json');
  const st = fs.statSync(file);
  let m = {};
  try { m = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch { return { id, name: id, updated: st.mtimeMs, dur: 0, thumb: null, clips: 0, loi: true }; }
  const clips = Array.isArray(m.clips) ? m.clips : [];
  let dur = 0;
  try { dur = DungVideo.layout(Object.assign({ clips: [], texts: [], overlays: [], audio: [] }, m)).total; } catch {}
  const c = clips.find(c => (c.type === 'video' || c.type === 'image') && c.file);
  return { id, name: m.name || id, updated: st.mtimeMs, dur: Math.round(dur * 10) / 10,
    thumb: c ? { type: c.type, file: c.file, t: c.in || 0 } : null, clips: clips.length };
}

const [cmd, dir] = process.argv.slice(2);
if (cmd === 'list') {
  const out = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => summary(path.join(dir, f))) : [];
  out.sort((a, b) => b.updated - a.updated);
  process.stdout.write(JSON.stringify(out));
}
