import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'splash',
    loadComponent: () => import('./pages/splash/splash.page').then(m => m.SplashPage)
  },
  {
    path: 'onboarding',
    loadComponent: () => import('./pages/onboarding/onboarding.page').then(m => m.OnboardingPage)
  },
  {
    path: 'auth',
    loadComponent: () => import('./pages/auth/auth.page').then(m => m.AuthPage)
  },
  {
    path: 'paywall',
    loadComponent: () => import('./pages/paywall/paywall.page').then(m => m.PaywallPage)
  },
  {
    path: 'study-plan-paywall',
    loadComponent: () => import('./pages/study-plan-paywall/study-plan-paywall.page').then(m => m.StudyPlanPaywallPage)
  },
  {
    path: 'profile-setup',
    loadComponent: () => import('./pages/profile-setup/profile-setup.page').then(m => m.ProfileSetupPage)
  },
  {
    path: 'subject-selection',
    loadComponent: () => import('./pages/subject-selection/subject-selection.page').then(m => m.SubjectSelectionPage)
  },
  {
    path: 'quiz',
    loadComponent: () => import('./pages/quiz/quiz.page').then(m => m.QuizPage)
  },
  {
    path: 'quiz-results',
    loadComponent: () => import('./pages/quiz-results/quiz-results.page').then(m => m.QuizResultsPage)
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./pages/dashboard/dashboard.page').then(m => m.DashboardPage)
  },
  {
    path: 'plan-tab',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'mock-test',
    loadComponent: () => import('./pages/mock-test/mock-test.page').then(m => m.MockTestPage)
  },
  {
    path: 'report-result',
    loadComponent: () => import('./pages/report-result/report-result.page').then(m => m.ReportResultPage)
  },
  {
    path: 'report-paywall',
    loadComponent: () => import('./pages/report-paywall/report-paywall.page').then(m => m.ReportPaywallPage)
  },
  {
    path: 'tutor-chat',
    loadComponent: () => import('./pages/tutor-chat/tutor-chat.page').then(m => m.TutorChatPage)
  },
  {
    path: 'profile',
    loadComponent: () => import('./pages/profile/profile.page').then(m => m.ProfilePage)
  },
  {
    path: '',
    redirectTo: 'splash',
    pathMatch: 'full'
  },
  {
    path: '**',
    redirectTo: 'splash'
  }
];
