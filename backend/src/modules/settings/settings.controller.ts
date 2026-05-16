import { Body, Controller, Get, Patch } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async get() {
    const settings = await this.settingsService.getSettings();
    return {
      ...settings,
      metaAppSecret: undefined,
      metaAppSecretSet: !!settings.metaAppSecret,
      openrouterApiKey: undefined,
      openrouterApiKeySet: !!settings.openrouterApiKey,
    };
  }

  @Patch()
  async update(@Body() dto: UpdateSettingsDto) {
    const updated = await this.settingsService.upsertSettings(dto);
    return {
      ...updated,
      metaAppSecret: undefined,
      metaAppSecretSet: !!updated.metaAppSecret,
      openrouterApiKey: undefined,
      openrouterApiKeySet: !!updated.openrouterApiKey,
    };
  }
}
