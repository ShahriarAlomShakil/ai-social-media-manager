import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async validateOwner(email: string, password: string): Promise<boolean> {
    const ownerEmail = this.config.get<string>('OWNER_EMAIL');
    const ownerHash = this.config.get<string>('OWNER_PASSWORD_HASH');

    if (!ownerEmail || !ownerHash) {
      throw new UnauthorizedException('Owner credentials not configured');
    }

    if (email !== ownerEmail) return false;
    return bcrypt.compare(password, ownerHash);
  }

  async login(email: string, password: string): Promise<{ accessToken: string }> {
    const valid = await this.validateOwner(email, password);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    const payload = { sub: 'owner', email, role: 'OWNER' };
    const accessToken = await this.jwtService.signAsync(payload);
    return { accessToken };
  }
}
