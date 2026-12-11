import { IsNotEmpty, IsString, IsUrl, MaxLength } from 'class-validator';

// FR-11: merchant credential / supporting document
export class SubmitMerchantDocumentDto {
  // e.g. TRADE_LICENSE, TIN_CERTIFICATE, PHARMACY_LICENSE
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  documentType: string;

  @IsUrl()
  @MaxLength(500)
  documentUrl: string;
}
