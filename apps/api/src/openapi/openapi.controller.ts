import { Controller, Get, Header } from '@nestjs/common';
import { OpenApiDocumentService } from './openapi-document.service.js';

@Controller()
export class OpenApiController {
  constructor(private readonly documents: OpenApiDocumentService) {}

  @Get('openapi.json')
  @Header('Cache-Control', 'no-cache')
  document() {
    return this.documents.getDocument();
  }
}
