import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RagService } from './rag.service';
import { KnowledgeDocument } from './entities/knowledge-document.entity';

@Module({
  imports: [TypeOrmModule.forFeature([KnowledgeDocument])],
  providers: [RagService],
  exports: [RagService],
})
export class RagModule {}
