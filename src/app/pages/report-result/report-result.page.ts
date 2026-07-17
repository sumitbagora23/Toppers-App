import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonContent, IonButton } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';

@Component({
  selector: 'app-report-result',
  templateUrl: './report-result.page.html',
  styleUrls: ['./report-result.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonButton]
})
export class ReportResultPage implements OnInit {
  isLoading = false;
  mockData: any = null;
  aiEvaluation = '';

  constructor(
    private router: Router,
    private firebaseService: FirebaseService
  ) {}

  async ngOnInit() {
    this.isLoading = true;
    const phone = this.firebaseService.getCurrentUserPhone() || '9999999999';

    // Retrieve local result first
    const localResult = localStorage.getItem('topper_mock_test_result');
    if (localResult) {
      this.mockData = JSON.parse(localResult);
    } else {
      // Fallback
      this.mockData = {
        overallReadiness: 60,
        confidence: 80,
        guesses: 1,
        subjectAccuracy: {
          Economy: 100,
          History: 0,
          'Current Affairs': 100,
          Science: 100,
          Polity: 0
        }
      };
    }

    try {
      this.aiEvaluation = await this.firebaseService.getAiResponseForMockTest(phone, this.mockData);
    } catch (e) {
      console.error(e);
      this.aiEvaluation = 'Study plan generated. Complete daily practice to bridge knowledge gaps.';
    } finally {
      this.isLoading = false;
    }
  }

  goToPaywall() {
    this.router.navigate(['/report-paywall']);
  }
}
