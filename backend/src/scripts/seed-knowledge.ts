import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { KnowledgeService } from '../modules/knowledge/knowledge.service';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'warn', 'error'],
  });

  const knowledge = app.get(KnowledgeService);

  console.log('--- Ingesting marketing playbook ---');
  const playbookResult = await knowledge.ingestPlaybook();
  console.log(`  Playbook: ${playbookResult.chunks} chunks stored`);

  console.log('--- Ingesting brands and products ---');
  const brandsResult = await knowledge.ingestAllBrands();
  console.log(`  Brands: ${brandsResult.brands}`);
  console.log(`  Brand chunks: ${brandsResult.totalChunks}`);
  console.log(`  Products: ${brandsResult.totalProducts}`);

  console.log('--- Done ---');
  await app.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
