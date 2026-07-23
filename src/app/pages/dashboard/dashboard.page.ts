import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonContent, IonButton, ToastController } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonButton]
})
export class DashboardPage implements OnInit {
  userName = 'Aarav';
  userGrade = '6';
  selectedSubjects: string[] = ['Maths', 'Science', 'English', 'Social'];
  isPremium = false;
  focusSubjects = 'Math & Social Studies';
  studyPlanReport: any = null;
  lastQuizCorrect = 3;
  lastQuizTotal = 5;

  constructor(
    private router: Router,
    private firebaseService: FirebaseService,
    private toastController: ToastController
  ) {}

  async ngOnInit() {
    await this.loadDashboardData();
  }

  async ionViewWillEnter() {
    await this.loadDashboardData();
  }

  async loadDashboardData() {
    const phone = this.firebaseService.getCurrentUserPhone() || '';
    
    // Check subscription status
    const subscription = await this.firebaseService.getUserSubscription(phone);
    if (subscription && subscription.status === 'active') {
      this.isPremium = true;
      if (!sessionStorage.getItem('topper_active_sub_toast_shown')) {
        sessionStorage.setItem('topper_active_sub_toast_shown', 'true');
        this.showToast('You already have an active subscription!');
      }
    } else {
      this.isPremium = localStorage.getItem('topper_premium_paid') === 'true';
    }

    // Load last quiz attempt data
    const lastAttempt = localStorage.getItem('topper_last_quiz_attempt');
    if (lastAttempt) {
      try {
        const parsed = JSON.parse(lastAttempt);
        this.lastQuizCorrect = parsed.lastQuizCorrect ?? 3;
        this.lastQuizTotal = parsed.lastQuizTotal ?? 5;
      } catch (e) {}
    } else {
      // Fallback: check profile doc
      const profile = await this.firebaseService.getUserProfile();
      if (profile && profile['quiz']) {
        this.lastQuizCorrect = profile['quiz'].lastQuizCorrect || 3;
        this.lastQuizTotal = profile['quiz'].lastQuizTotal || 5;
      }
    }

    // Load AI Study Plan Report (always load fresh from storage!)
    const localReport = localStorage.getItem('topper_study_plan_report');
    if (localReport) {
      try {
        this.studyPlanReport = JSON.parse(localReport);
        console.log('[Dashboard] Loaded active AI study plan report:', this.studyPlanReport);
      } catch (e) {}
    } else {
      this.studyPlanReport = null;
    }

    if (!this.studyPlanReport && phone) {
      // Fallback: fetch from Firestore or trigger new generation with whatever results we have
      const localResults = JSON.parse(localStorage.getItem('topper_quiz_results') || '[]');
      const lastResult = localResults.length > 0 ? localResults[localResults.length - 1] : { score: 3, total: 5 };
      this.studyPlanReport = await this.firebaseService.generateAIStudyPlan(phone, lastResult);
    }

    // Get focus subjects from local quiz results
    const localResults = JSON.parse(localStorage.getItem('topper_quiz_results') || '[]');
    if (localResults && localResults.length > 0) {
      const lastResult = localResults[localResults.length - 1];
      const answers = lastResult.answers || [];
      const missed: string[] = [];
      if (answers.length >= 5) {
        if (!answers[0].isCorrect) missed.push('Math');
        if (!answers[1].isCorrect) missed.push('English');
        if (!answers[2].isCorrect) missed.push('Hindi');
        if (!answers[3].isCorrect) missed.push('Computer Sci.');
        if (!answers[4].isCorrect) missed.push('Social Science');
      }
      if (missed.length > 0) {
        this.focusSubjects = missed.join(' & ');
      }
    }

    const profile = await this.firebaseService.getUserProfile();
    if (profile) {
      this.userName = profile.name ? profile.name.split(' ')[0] : 'Aarav';
      this.userGrade = profile.grade || '6';
      if (profile.subjects && profile.subjects.length > 0) {
        // Map display names
        this.selectedSubjects = profile.subjects.map((s: any) => {
          if (s === 'Math') return 'Maths';
          if (s === 'Social Studies') return 'Social';
          return s;
        });
      }
    }
  }

  goToTutorChat(mode: string = 'voice') {
    this.router.navigate(['/tutor-chat'], { queryParams: { mode } });
  }

  goToQuiz() {
    this.router.navigate(['/quiz']);
  }

  goToMockTest() {
    this.router.navigate(['/mock-test']);
  }

  goToSubjectSelection() {
    this.router.navigate(['/subject-selection']);
  }

  goToPaywall() {
    this.router.navigate(['/study-plan-paywall']);
  }

  goToQuizResults() {
    this.router.navigate(['/quiz-results']);
  }

  goToProfile() {
    this.router.navigate(['/profile']);
  }

  getSubjectEmoji(sub: string): string {
    switch(sub.toLowerCase()) {
      case 'math':
      case 'maths': return '➗';
      case 'science': return '🔬';
      case 'english': return '📖';
      case 'social':
      case 'social studies':
      case 'social science': return '🌎';
      case 'hindi': return '📚';
      case 'computer sci.':
      case 'computer science':
      case 'computer': return '💻';
      // Science Stream
      case 'physics': return '⚡';
      case 'chemistry': return '🧪';
      case 'biology': return '🧬';
      // Commerce Stream
      case 'accountancy': return '📊';
      case 'business studies': return '💼';
      case 'economics': return '🪙';
      // Arts Stream
      case 'history': return '🏛️';
      case 'geography': return '🗺️';
      case 'political sci.':
      case 'political science': return '⚖️';
      case 'sociology': return '👥';
      default: return '✍️';
    }
  }

  getSubjectColorClass(sub: string): string {
    switch(sub.toLowerCase()) {
      case 'math':
      case 'maths': return 'bg-purple-light';
      case 'science': return 'bg-green-light';
      case 'english': return 'bg-orange-light';
      case 'social':
      case 'social studies':
      case 'social science': return 'bg-blue-light';
      case 'hindi': return 'bg-red-light';
      case 'computer sci.':
      case 'computer science':
      case 'computer': return 'bg-teal-light';
      // Science Stream
      case 'physics': return 'bg-purple-light';
      case 'chemistry': return 'bg-teal-light';
      case 'biology': return 'bg-green-light';
      // Commerce Stream
      case 'accountancy': return 'bg-blue-light';
      case 'business studies': return 'bg-orange-light';
      case 'economics': return 'bg-teal-light';
      // Arts Stream
      case 'history': return 'bg-red-light';
      case 'geography': return 'bg-blue-light';
      case 'political sci.':
      case 'political science': return 'bg-purple-light';
      case 'sociology': return 'bg-teal-light';
      default: return 'bg-purple-light';
    }
  }

  logout() {
    this.firebaseService.logout();
    this.router.navigate(['/auth']);
  }

  async showToast(message: string) {
    const toast = await this.toastController.create({
      message: message,
      duration: 1500,
      position: 'top'
    });
    await toast.present();
  }
}
