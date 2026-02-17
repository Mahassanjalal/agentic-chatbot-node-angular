import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { KnowledgeBaseService } from './knowledge-base.service';
import { JwtAuthGuard, RolesGuard } from '../common/guards';
import { Roles } from '../common/decorators';
import { Role } from '../common/enums';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('knowledge-base')
export class KnowledgeBaseController {
  constructor(private kbService: KnowledgeBaseService) {}

  @Get()
  @Roles(Role.ADMIN)
  async getAllDocuments() {
    return this.kbService.getAllDocuments();
  }

  @Post()
  @Roles(Role.ADMIN)
  async addDocument(
    @Body() body: { title: string; content: string; category: string },
  ) {
    return this.kbService.addDocument(body.title, body.content, body.category);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  async deleteDocument(@Param('id') id: string) {
    return this.kbService.deleteDocument(id);
  }

  @Get('rules/:category')
  async getRulesByCategory(@Param('category') category: string) {
    return this.kbService.getRulesByCategory(category);
  }
}
