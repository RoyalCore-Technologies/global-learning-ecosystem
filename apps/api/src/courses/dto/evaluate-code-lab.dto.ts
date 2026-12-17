import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class EvaluateCodeLabDto {
  @IsEnum(['javascript', 'typescript', 'python'])
  language!: 'javascript' | 'typescript' | 'python';

  @IsString()
  @IsNotEmpty()
  @MaxLength(16384)
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  lessonTitle?: string;
}
