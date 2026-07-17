import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonContent, IonButton, ToastController } from '@ionic/angular/standalone';
import { RazorpayService } from '../../services/razorpay.service';
import { FirebaseService } from '../../services/firebase.service';

@Component({
  selector: 'app-paywall',
  templateUrl: './paywall.page.html',
  styleUrls: ['./paywall.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonButton]
})
export class PaywallPage implements OnInit {
  userPhone: string = '';
  isLoading = false;
  redirectTo: string | null = null;
  
  score = 3;
  total = 5;
  userGrade = '6';
  focusSubjects = 'Math & Social Science';

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private razorpayService: RazorpayService,
    private firebaseService: FirebaseService,
    private toastController: ToastController,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    this.userPhone = this.firebaseService.getCurrentUserPhone() || '';
    
    // Subscribe to query params for redirects
    this.route.queryParams.subscribe(params => {
      this.redirectTo = params['redirectTo'] || null;
    });
    
    // Fetch profile
    const profile = await this.firebaseService.getUserProfile();
    if (profile) {
      if (profile.grade) {
        this.userGrade = profile.grade;
      }
    }

    // Calculate score and focus subjects from local storage results
    const localResults = JSON.parse(localStorage.getItem('topper_quiz_results') || '[]');
    if (localResults && localResults.length > 0) {
      const lastResult = localResults[localResults.length - 1];
      this.score = lastResult.score;
      this.total = lastResult.total;
      
      const answers = lastResult.answers || [];
      const missed: string[] = [];
      const subjects = ['Math', 'English', 'Hindi', 'Computer Sci.', 'Social Science'];
      if (answers.length >= 5) {
        if (!answers[0].isCorrect) missed.push('Math');
        if (!answers[1].isCorrect) missed.push('English');
        if (!answers[2].isCorrect) missed.push('Hindi');
        if (!answers[3].isCorrect) missed.push('Computer Sci.');
        if (!answers[4].isCorrect) missed.push('Social Science');
      }
      if (missed.length > 0) {
        this.focusSubjects = missed.join(' & ');
      } else {
        this.focusSubjects = 'All Clear';
      }
    }
  }

  selectedPlan: 'annual' | 'monthly' = 'annual';

  selectPlan(plan: 'annual' | 'monthly') {
    this.selectedPlan = plan;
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

      const isTrial = this.selectedPlan === 'annual';
      const amount = isTrial ? 49 : 499;
      
      const response = await this.razorpayService.checkout(
        amount,
        isTrial ? '7-Day Trial - Unlimited Stories' : 'Monthly Subscription - Unlimited Stories',
        {
          name: 'Topper Student',
          email: 'student@topper.edu',
          contact: this.userPhone
        },
        subscriptionResponse.id,
        isTrial
      );
 
      if (response && response.razorpay_payment_id) {
        await this.handlePaymentSuccess(
          response.razorpay_payment_id,
          subscriptionResponse.id,
          this.userPhone
        );
      }
    } catch (error: any) {
      this.clearSubscriptionInterval();
      if (error.message === 'PAYMENT_CANCELLED') {
        this.showToast('Payment cancelled. Unlock your study plan to boost your grades.', 'warning');
      } else {
        this.showToast(error.message || 'Payment initiation failed.', 'danger');
      }
    } finally {
      this.isLoading = false;
    }
  }

  async fetchSubscriptionDetails(subscriptionId: string) {
    try {
      // 1. Poll the Firebase Cloud Function API endpoint to check if status became active
      const statusResponse = await this.firebaseService.fetchRazorpaySubscriptionStatus(subscriptionId);
      if (statusResponse && (statusResponse.status === 'active' || statusResponse.status === 'authenticated')) {
        this.clearSubscriptionInterval();
        const planType = this.selectedPlan === 'annual' ? 'trial' : 'regular';
        
        await this.firebaseService.activateSubscriptionAfterPayment(this.userPhone, subscriptionId, planType);
        
        const successMessage = planType === 'trial'
          ? 'Trial activated successfully! Enjoy 7 days of unlimited access.'
          : 'Subscription activated successfully!';
        this.showToast(successMessage, 'success');
        this.redirectUser();
        return;
      }

      // 2. Fallback check: query Firestore document directly
      const subscription = await this.firebaseService.getUserSubscription(this.userPhone, true);
      if (subscription && subscription.status === 'active') {
        this.clearSubscriptionInterval();
        this.showToast('Subscription activated successfully!', 'success');
        this.redirectUser();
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
 
  private async handlePaymentSuccess(paymentId: string, subscriptionId: string, phoneNumber: string) {
    try {
      this.isLoading = true;
      this.cdr.detectChanges();
      this.clearSubscriptionInterval();
      
      const planType = this.selectedPlan === 'annual' ? 'trial' : 'regular';
      
      // 1. Activate the subscription in the Firestore Database
      await this.firebaseService.activateSubscriptionAfterPayment(phoneNumber, paymentId, planType);
      
      // 2. Fetch the updated subscription detail
      const subscription = await this.firebaseService.getUserSubscription(phoneNumber);
      const isTrial = subscription?.isTrial === true;
      const amount = isTrial ? 49.00 : 499.00;
      
      // 3. Show Success Message
      const successMessage = isTrial
        ? 'Trial activated successfully! Enjoy 7 days of unlimited access.'
        : 'Subscription activated successfully!';
      this.showToast(successMessage, 'success');
      
      // 4. Log Purchase Analytics (FB/mock)
      console.log(`[Analytics] Logging purchase event for amount: ${amount} INR`);
 
      // 5. Redirect the user
      this.redirectUser();
    } catch (error) {
      console.error('Payment activation error:', error);
      this.showToast('Could not activate subscription. Please contact support.', 'danger');
    } finally {
      this.isLoading = false;
      this.cdr.detectChanges();
    }
  }

  private async redirectUser() {
    await this.navigateAfterPaywall();
  }

  async goBack() {
    await this.navigateAfterPaywall();
  }

  private async navigateAfterPaywall() {
    if (this.redirectTo && this.redirectTo !== '/dashboard') {
      this.router.navigate([this.redirectTo]);
      return;
    }
    const profile = await this.firebaseService.getUserProfile();
    if (!profile || !profile.name) {
      this.router.navigate(['/profile-setup']);
      return;
    }
    if (!profile.subjects || profile.subjects.length === 0) {
      this.router.navigate(['/subject-selection']);
      return;
    }
    const localResults = JSON.parse(localStorage.getItem('topper_quiz_results') || '[]');
    if (localResults.length === 0 && !profile.quiz) {
      this.router.navigate(['/quiz']);
      return;
    }
    this.router.navigate(['/dashboard']);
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
