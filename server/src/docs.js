import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

const specPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'openapi.yaml');

let rawSpec;
let parsedSpec;

function readSpec() {
  rawSpec ??= readFileSync(specPath, 'utf8');
  return rawSpec;
}

export function loadOpenApiSpec() {
  parsedSpec ??= parse(readSpec());
  return parsedSpec;
}

export function mountApiDocs(api) {
  api.get('/docs/openapi.yaml', (req, res) => {
    res.type('application/yaml').send(readSpec());
  });
  api.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(loadOpenApiSpec(), {
      customSiteTitle: 'API đặt vé sự kiện — IT4409 Nhóm 13',
    }),
  );
}
