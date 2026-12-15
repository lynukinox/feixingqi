import {defineConfig} from 'vite';
import {gzipSync} from 'node:zlib';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// Compress once during build so mobile downloads don't cost CPU during a game.
const compressAssets={
  name:'compress-game-assets',
  apply:'build',
  async writeBundle({dir},bundle){
    const files=Object.keys(bundle).filter(name=>/\.(js|css)$/.test(name));
    await Promise.all([...files,'board.svg'].map(async name=>{
      const path=join(dir,name);
      const bytes=await readFile(name==='board.svg'?'public/board.svg':path);
      await writeFile(path+'.gz',gzipSync(bytes,{level:9}));
    }));
  }
};
export default defineConfig({
  plugins: [compressAssets],
  // Keep the engine cacheable across UI releases without delaying board startup.
  build: {
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'phaser', test: /[\\/]node_modules[\\/]phaser[\\/]/ }] } },
    },
  },
  server: { proxy: { '/socket.io': { target: 'http://127.0.0.1:3001', ws: true } } },
});
