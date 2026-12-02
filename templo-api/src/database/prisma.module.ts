import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { TransferenciaAlunoService } from './transferencia-aluno.service';
import { UploadModule } from "src/upload/upload.module";

@Global()
@Module({
    imports: [UploadModule],
    providers: [PrismaService, TransferenciaAlunoService],
    exports: [PrismaService, TransferenciaAlunoService],
})
export class PrismaModule {}