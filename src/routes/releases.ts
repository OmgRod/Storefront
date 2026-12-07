import { FastifyInstance } from 'fastify';
import { authenticateApiKey } from '../auth/apiKey.js';
import { writeFlatpakMetadataFiles } from '../services/linuxBuilds.js';
import { processReleaseUpload, ReleaseUploadError } from '../services/releases.js';

export async function releaseRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post(
    '/api/v1/releases',
    { preHandler: authenticateApiKey },
    async (request, reply) => {
      try {
        const result = await processReleaseUpload(request, request.apiKey);
        if (result.linuxConversion?.builds?.some((b) => b.format === 'flatpak' && b.status === 'ready')) {
          await writeFlatpakMetadataFiles();
        }
        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof ReleaseUploadError) {
          return reply.code(err.statusCode).send({ error: err.message });
        }
        throw err;
      }
    }
  );
}
