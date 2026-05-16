import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as CryptoJS from 'crypto-js';

@Injectable()
export class TokenEncryptionService {
  private readonly key: string;

  constructor(private readonly config: ConfigService) {
    this.key = this.config.getOrThrow<string>('TOKEN_ENCRYPTION_KEY');
  }

  encrypt(plain: string): string {
    return CryptoJS.AES.encrypt(plain, this.key).toString();
  }

  decrypt(cipher: string): string {
    const bytes = CryptoJS.AES.decrypt(cipher, this.key);
    return bytes.toString(CryptoJS.enc.Utf8);
  }
}
