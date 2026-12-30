import 'reflect-metadata';
import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { BotService } from './bots';
import {
  AuthController,
  AuthorizationService,
  ControlPlaneRepository,
  IdentityService,
} from './identity';
import { SessionService } from './sessions';

const { validate, ConfigurationError } = require('@community-bot/shared-config');

@Controller('health')
class HealthController {
  @Get('live')
  live() {
    return { status: 'ok', scope: 'scaffold' };
  }

  @Get('ready')
  ready() {
    throw new ServiceUnavailableException();
  }
}

@Module({
  controllers: [HealthController, AuthController],
  providers: [
    ControlPlaneRepository,
    AuthorizationService,
    IdentityService,
    BotService,
    SessionService,
  ],
})
class AppModule {}

async function bootstrap() {
  validate(process.env);
  const app = await NestFactory.create(AppModule);
  await app.listen(Number(process.env.API_PORT || 3000), process.env.API_BIND_HOST || '127.0.0.1');
}

bootstrap().catch((error) => {
  console.error(
    error instanceof ConfigurationError
      ? error.message
      : 'Invalid configuration or startup failure',
  );
  process.exit(1);
});
