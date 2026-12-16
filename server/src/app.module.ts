import { Push } from './push';
import { VoiceController } from './api-voice';
import { GymController } from './api-gym';
import { SickController, SickService } from './api-sick';
import { OnboardingAdminController, OnboardingController } from './api-onboarding';
import { AdminPushController, LoopController } from './api-loop';
import { DietController } from './api-diet';
import { CommunityController } from './api-community';
import { ToursController } from './api-tours';
import { PlanController, PlanTickInterceptor } from './plan-catalog';
import { randomBytes } from 'node:crypto';
import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminController } from './admin';
import { CoreController } from './api-core';
import { LifeController } from './api-life';
import { MoneyController } from './api-money';
import { MoneyController2 } from './api-money2';
import { SocialController } from './api-social';
import { GuidedController } from './api-guided';
import { AnimationsAdminController, Journey, JourneyController } from './api-journey';
import { HealthController2 } from './api-health';
import { FaithController2 } from './api-faith2';
import { Quran, QuranAdminController, QuranController } from './api-quran';
import { CycleController } from './api-cycle';
import { FamilyController } from './api-family';
import { GrowthTables, Kids, KidsAdminController, KidsController } from './api-kids';
import { KidController, Parent, ParentController, TeenController } from './api-parent';
import { Billing, BillingAdminController, BillingController, BillingHooksController, OrgController, Orgs } from './api-billing';
import { Cycle } from './cycle-service';
import { MedBook, MedPhotoController } from './api-medphoto';
import { PopupsAdminController, PopupsController } from './api-popups';
import { SettingsAdminController } from './api-settings';
import { PregnancyController, PregnancyService } from './api-pregnancy';
import { OwnLists, OwnListsController } from './api-own';
import { NeedsController, StoriesController } from './api-stories';
import { PersonasController } from './api-personas';
import { Meds, MedsController, SmsAdminController, SmsController, SmsPatterns } from './api-meds';
import { Ai } from './ai';
import { Privacy, PrivacyController } from './api-privacy';
import { ExperimentsAdminController } from './experiments';
import { I18nController, LocalesAdminController } from './api-i18n';
import { ChatPhotoController, ChatPhotos, ChatPhotosAdminController, FoodPhotoController, VideoFilesController, Videos, VideosAdminController, DishPhotosAdminController, DishFilesController, WeekFilesController, WeekPicturesAdminController, AvatarController, AvatarFilesController } from './api-media';
import { AdminCrashController, CrashController } from './api-crash';
import { PilgrimageController, QadaController } from './api-faith3';
import { LifeOsController } from './api-lifeos';
import { P4Controller, P4Jobs } from './api-p4';
import { CoverageAdminController, QaAdminController } from './api-qa';
import { ShareAdminController, ShareController } from './share';
import { ReviewController } from './review';
import { P2 } from './p2';
import { Integrations, IntegrationsAdminController } from './integrations';
import { FeatureGuard, Features, FeaturesAdminController, FeaturesController } from './features';
import { AuthController, AuthService } from './auth';
import { AuthGuard } from './common';
import { DayService } from './days';
import { Db } from './db';
import { HealthController } from './health';
import { ResourceController } from './resources';

@Module({
  imports: [
    JwtModule.register({ secret: process.env.JWT_SECRET ?? randomBytes(32).toString('hex'), signOptions: { expiresIn: '15m' } }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 240 }]),
  ],
  controllers: [CrashController, AdminCrashController, AvatarController, AvatarFilesController, VoiceController, OwnListsController, PersonasController, NeedsController, StoriesController, PregnancyController, PopupsController, PopupsAdminController, SettingsAdminController, MedPhotoController, GymController, SickController, LoopController, AdminPushController, OnboardingController, OnboardingAdminController, DietController, CommunityController, ToursController, PlanController, HealthController, AuthController, CoreController, LifeController, SmsController, MoneyController2, MoneyController, SocialController, GuidedController, JourneyController, AnimationsAdminController, HealthController2, FaithController2, QuranController, QuranAdminController, CycleController, FamilyController, KidsController, KidsAdminController, ParentController, TeenController, KidController, BillingController, BillingHooksController, OrgController, BillingAdminController, MedsController, SmsAdminController, VideoFilesController, VideosAdminController, DishPhotosAdminController, DishFilesController, WeekPicturesAdminController, WeekFilesController, ChatPhotoController, ChatPhotosAdminController, FoodPhotoController, PrivacyController, ExperimentsAdminController, I18nController, LocalesAdminController, PilgrimageController, QadaController, LifeOsController, P4Controller, QaAdminController, CoverageAdminController, ShareController, ShareAdminController, ReviewController, ResourceController, FeaturesController, FeaturesAdminController, IntegrationsAdminController, AdminController],
  providers: [Push, PregnancyService, OwnLists, MedBook, SickService, Db, AuthService, DayService, P2, P4Jobs, Features, Integrations, Journey, Quran, Cycle, GrowthTables, Kids, Parent, Billing, Orgs, Ai, Meds, SmsPatterns, Videos, ChatPhotos, Privacy, { provide: APP_GUARD, useClass: ThrottlerGuard }, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_GUARD, useClass: FeatureGuard }, { provide: APP_INTERCEPTOR, useClass: PlanTickInterceptor }],
})
export class AppModule {}
