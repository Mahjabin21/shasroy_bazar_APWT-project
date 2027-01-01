import { NestFactory, Reflector } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { frontendUrl, trustedProxies } from './common/deploy-settings.js';
import { securityHeaders } from './common/middleware/security-headers.middleware.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Behind a host's proxy: use the visitor's own IP address for the limits (TRUST_PROXY in .env)
  app.set('trust proxy', trustedProxies());

  app.disable('x-powered-by');
  app.use(securityHeaders);

  // Allow the Next.js frontend (FRONTEND_URL in .env) to call this API from the browser
  app.enableCors({
    origin: frontendUrl(),
    methods: ['POST', 'GET', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Applies @Exclude() on entities, so PIN and password hashes are never sent in a response
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));

  const config = new DocumentBuilder()
    .setTitle('Shasroy Bazar API')
    .setDescription('Shasroy Bazar Backend API Documentation')
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'JWT-auth')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  await app.listen(process.env.PORT ?? 3000);
}

await bootstrap();
