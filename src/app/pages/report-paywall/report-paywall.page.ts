import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonContent, IonButton, ToastController } from '@ionic/angular/standalone';
import { RazorpayService } from '../../services/razorpay.service';
import { FirebaseService } from '../../services/firebase.service';

interface WeakSubject {
  name: string;
  gapPercent: number;
}

@Component({
  selector: 'app-report-paywall',
  templateUrl: './report-paywall.page.html',
  styleUrls: ['./report-paywall.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonButton]
})
export class ReportPaywallPage implements OnInit {
  isLoading = false;
  userPhone = '';

  mockData: any = null;
  weakSubjects: WeakSubject[] = [];
  targetRevisionDays = 14;

  constructor(
    private router: Router,
    private razorpayService: RazorpayService,
    private firebaseService: FirebaseService,
    private toastController: ToastController,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    this.userPhone = this.firebaseService.getCurrentUserPhone() || '';

    const localResult = localStorage.getItem('topper_mock_test_result');
    if (localResult) {
      this.mockData = JSON.parse(localResult);
    } else {
      // Fallback matching default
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

    this.calculateIndicators();
  }

  calculateIndicators() {
    if (!this.mockData || !this.mockData.subjectAccuracy) return;

    // 1. Calculate Knowledge Gaps: top 3 weakest subjects
    const subjects = Object.keys(this.mockData.subjectAccuracy);
    const sortedSubjects = subjects.map(name => {
      const accuracy = this.mockData.subjectAccuracy[name] || 0;
      return {
        name,
        gapPercent: 100 - accuracy
      };
    }).sort((a, b) => b.gapPercent - a.gapPercent);

    // Get top 3 weakest
    this.weakSubjects = sortedSubjects.slice(0, 3);

    // 2. Calculate Target Revision Days based on guesses
    const guesses = this.mockData.guesses || 0;
    if (guesses >= 4) {
      this.targetRevisionDays = 28;
    } else if (guesses >= 2) {
      this.targetRevisionDays = 21;
    } else {
      this.targetRevisionDays = 14;
    }
  }

  async startSubscription() {
    this.isLoading = true;
    try {
      // Clear local storage cache so we do not read stale premium state
      localStorage.removeItem('topper_subscription');
      localStorage.removeItem('topper_premium_paid');

      // Step A: Contact Firebase Cloud Function: Create subscription entity
      const subscriptionResponse = await this.firebaseService.createRazorpaySarthiSubscription(this.userPhone);
      
      // Step B: Poll for Status Updates
      this.clearSubscriptionInterval();
      this.firebaseService.interval = setInterval(() => {
        this.fetchSubscriptionDetails(subscriptionResponse.id);
      }, 10000);

      const amount = 49;
      const response = await this.razorpayService.checkout(
        amount,
        'Unlock Mock Test Study Plan',
        {
          name: 'Topper Student',
          email: 'student@topper.edu',
          contact: this.userPhone
        },
        subscriptionResponse.id,
        true // isTrial = true for ₹49 mock test unlock
      );
 
      if (response && response.razorpay_payment_id) {
        await this.handlePaymentSuccess(response.razorpay_payment_id, subscriptionResponse.id, this.userPhone);
      }
    } catch (error: any) {
      this.clearSubscriptionInterval();
      if (error.message === 'PAYMENT_CANCELLED') {
        this.showToast('Payment cancelled.', 'warning');
      } else {
        this.showToast(error.message || 'Payment failed.', 'danger');
      }
    } finally {
      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }

  async fetchSubscriptionDetails(subscriptionId: string) {
    try {
      // 1. Poll the Firebase Cloud Function API endpoint to check if status became active
      const statusResponse = await this.firebaseService.fetchRazorpaySubscriptionStatus(subscriptionId);
      if (statusResponse && (statusResponse.status === 'active' || statusResponse.status === 'authenticated')) {
        this.clearSubscriptionInterval();
        
        await this.firebaseService.activateSubscriptionAfterPayment(this.userPhone, subscriptionId, 'trial');
        this.showToast('Mock Test Study Plan unlocked successfully!', 'success');
        this.router.navigate(['/plan-tab']);
        return;
      }

      // 2. Fallback check: query Firestore document directly
      const subscription = await this.firebaseService.getUserSubscription(this.userPhone, true);
      if (subscription && subscription.status === 'active') {
        this.clearSubscriptionInterval();
        this.showToast('Mock Test Study Plan unlocked successfully!', 'success');
        this.router.navigate(['/plan-tab']);
      }
    } catch (e) {
      console.warn('Error polling subscription details:', e);
    }
  }

  clearSubscriptionInterval() {
    if (this.firebaseService.interval) {
      clearInterval(this.firebaseService.interval);
      this.firebaseService.interval = null;
    }
  }
 
  async handlePaymentSuccess(paymentId: string, subscriptionId: string, phone: string) {
    try {
      this.isLoading = true;
      this.cdr.detectChanges();
      this.clearSubscriptionInterval();
 
      // Activate subscription as trial (7-day for ₹49)
      await this.firebaseService.activateSubscriptionAfterPayment(phone, paymentId, 'trial');
      
      const successMessage = 'Mock Test Study Plan unlocked successfully!';
      this.showToast(successMessage, 'success');

      await this.firebaseService.logPurchaseEvent(49.00, 'INR');

      // Redirect user to the plan-tab (which redirects to dashboard)
      this.router.navigate(['/plan-tab']);
    } catch (e) {
      console.error(e);
      this.showToast('Failed to activate subscription.', 'danger');
    } finally {
      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }

  goBack() {
    this.router.navigate(['/report-result']);
  }

  private async showToast(message: string, color: 'success' | 'warning' | 'danger') {
    const toast = await this.toastController.create({
      message,
      duration: 3000,
      position: 'bottom',
      color
    });
    await toast.present();
  }
}
