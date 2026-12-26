// Added by Dinh Hung Luu Studio: static bundle served by Studio's loopback server.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
const root=path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({base:'/shotcraft/',plugins:[react()],resolve:{preserveSymlinks:true,alias:{'@proj':path.join(root,'proj-stub'),'@demos':path.join(root,'demosrc')}},build:{chunkSizeWarningLimit:3000},publicDir:false});
