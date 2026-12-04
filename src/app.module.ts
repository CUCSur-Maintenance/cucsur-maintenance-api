import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { DepartmentsModule } from './modules/departments/departments.module';
import { ReportsModule } from './modules/reports/reports.module';
import { AccessCodesModule } from './modules/access-codes/access-codes.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SlaModule } from './modules/sla/sla.module';
import { StatsModule } from './modules/stats/stats.module';
import { UploadModule } from './modules/upload/upload.module';
import { join } from 'path';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ScheduleModule } from '@nestjs/schedule';

@Module({
	imports: [
		ScheduleModule.forRoot(),
		ServeStaticModule.forRoot({
			rootPath: join(process.cwd(), 'uploads'),
			serveRoot: '/uploads',
		}),
		PrismaModule,
		AuthModule,
		UsersModule,
		DepartmentsModule,
		ReportsModule,
		AccessCodesModule,
		NotificationsModule,
		SlaModule,
		StatsModule,
		UploadModule,
	],
	controllers: [AppController],
	providers: [AppService],
})
export class AppModule {}
