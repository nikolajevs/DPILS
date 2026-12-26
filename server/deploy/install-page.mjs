#!/usr/bin/env node
/* node server/deploy/install-page.mjs <folder>: the page built there with PAGE_OUT goes into dist/ (tools/page-install.mjs),
   with the files of STATIC (vite.config.mjs). WARM=http://127.0.0.1:3000 — the address of a server that is not restarted. */
import { installPage } from '../../tools/page-install.mjs';
import { STATIC } from '../../vite.config.mjs';

const r = await installPage(process.argv[2], 'dist', STATIC, { warm: process.env.WARM });
console.log(`page: ${r.files} files of the bundle, ${r.copied} changed static file(s), ${r.old} files of the pages before kept for a day`);
