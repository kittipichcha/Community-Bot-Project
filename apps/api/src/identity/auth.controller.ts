import crypto from 'node:crypto';
import { Controller, Get, Inject, Req, Res } from '@nestjs/common';
import { IdentityService } from './identity.service';

export interface HttpRequestLike {
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, unknown>;
  originalUrl?: string;
  url?: string;
}

export interface HttpResponseLike {
  setHeader(name: string, value: string): unknown;
  status(code: number): { json(body: unknown): unknown };
}

@Controller('api/v1/auth')
export class AuthController {
  constructor(
    @Inject(IdentityService) private readonly identityService: IdentityService,
  ) {}

  @Get('me')
  getMe(@Req() req: HttpRequestLike, @Res() res: HttpResponseLike): void {
    const rawCookie = req.headers?.cookie;
    const cookieHeader = Array.isArray(rawCookie) ? rawCookie.join('; ') : rawCookie;
    const rawUrl = req.originalUrl ?? req.url ?? '';
    const qIdx = rawUrl.indexOf('?');
    const rawQueryString = qIdx === -1 ? '' : rawUrl.slice(qIdx + 1);

    const result = this.identityService.getAuthMe({
      cookieHeader,
      query: req.query,
      rawQueryString,
      traceId: crypto.randomUUID(),
    });

    for (const [name, value] of Object.entries(result.headers)) {
      res.setHeader(name, value);
    }
    res.status(result.status).json(result.body);
  }
}
