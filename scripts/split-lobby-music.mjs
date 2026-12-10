// Cuts the long lobby soundtrack into short parts the lobby shuffles between.
// Usage: npm run music   (needs ffmpeg and ffprobe on PATH)
//
// The source in assets-source/music is a one-hour mix stored twice back to back (its quiet gaps repeat
// exactly 3655 s apart), so only the first hour is used. Parts are cut without re-encoding, so the
// audio is untouched; the player crossfades between them, which hides the hard cut points.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.resolve(process.argv[2] ?? path.join(projectRoot, 'assets-source', 'music', 'cowboy-countryside-music.mp3'));
const outDir = path.join(projectRoot, 'public', 'music', 'lobby');
const UNIQUE_SECONDS = 3655;
const PART_SECONDS = 150;

await fs.rm(outDir, { recursive: true, force: true });
await fs.mkdir(outDir, { recursive: true });

execFileSync(
  'ffmpeg',
  [
    '-hide_banner', '-loglevel', 'error',
    '-i', source,
    '-t', String(UNIQUE_SECONDS),
    '-map', '0:a', '-c', 'copy',
    '-f', 'segment', '-segment_time', String(PART_SECONDS), '-reset_timestamps', '1',
    path.join(outDir, 'part-%02d.mp3'),
  ],
  { stdio: 'inherit' },
);

const files = (await fs.readdir(outDir)).filter((f) => f.endsWith('.mp3')).sort();
const parts = files.map((file) => {
  const duration = Number(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(outDir, file)])
      .toString()
      .trim(),
  );
  return { src: `/music/lobby/${file}`, duration: Math.round(duration * 10) / 10 };
});

await fs.writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify({ parts }, null, 2)}\n`);
console.log(`Wrote ${parts.length} parts to ${path.relative(projectRoot, outDir)}`);
