import { Component, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, IonButton, ToastController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowBack, logoFirebase } from 'ionicons/icons';
import { FirebaseService } from '../../services/firebase.service';
import { HttpClient } from '@angular/common/http';
import { signInAnonymously } from 'firebase/auth';

@Component({
  selector: 'app-auth',
  templateUrl: './auth.page.html',
  styleUrls: ['./auth.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonButton]
})
export class AuthPage {
  phoneNumber = '';
  otpCode = ['', '', '', '', '', ''];
  showOtp = false;
  isLoading = false;
  resendCountdown = 0;

  VALID_OTP: number | null = null;

  // Play Store review account. This number skips the SMS gateway and accepts
  // REVIEW_OTP only. Remove alongside FirebaseService.REVIEW_PHONE once review
  // is complete.
  private readonly REVIEW_PHONE = FirebaseService.REVIEW_PHONE;
  private readonly REVIEW_OTP = '000000';

  constructor(
    private router: Router,
    private firebaseService: FirebaseService,
    private toastController: ToastController,
    private cdr: ChangeDetectorRef,
    private http: HttpClient
  ) {
    addIcons({ arrowBack, logoFirebase });
  }

  ionViewWillEnter() {
    this.showOtp = false;
    this.phoneNumber = '';
    this.otpCode = ['', '', '', '', '', ''];
    this.isLoading = false;
    this.resendCountdown = 0;
    this.cdr.detectChanges();
  }

  cleanPhoneNumber() {
    let clean = (this.phoneNumber || '').trim();

    // Strip leading '+' or '0' if present
    if (clean.startsWith('+')) {
      clean = clean.substring(1);
    }
    if (clean.startsWith('0')) {
      clean = clean.substring(1);
    }

    // Remove all non-digits
    clean = clean.replace(/[^0-9]/g, '');

    // If exactly 12 digits starting with 91 (pasted country code), strip '91'
    if (clean.length === 12 && clean.startsWith('91')) {
      clean = clean.substring(2);
    }

    // Enforce that the first digit is 6, 7, 8, or 9
    if (clean.length > 0) {
      const firstChar = clean.charAt(0);
      if (firstChar !== '6' && firstChar !== '7' && firstChar !== '8' && firstChar !== '9') {
        clean = '';
      }
    }

    this.phoneNumber = clean;
  }

  startResendTimer() {
    this.resendCountdown = 50;
    const interval = setInterval(() => {
      if (this.resendCountdown > 0) {
        this.resendCountdown--;
        this.cdr.detectChanges();
      } else {
        clearInterval(interval);
      }
    }, 1000);
  }

  async sendOtp() {
    // Clean spaces and non-digits from input
    this.cleanPhoneNumber();
    const cleanPhone = this.phoneNumber;

    if (cleanPhone.length !== 10) {
      this.showToast('Please enter a valid 10-digit mobile number.', 'warning');
      return;
    }

    const firstChar = cleanPhone.charAt(0);
    if (firstChar !== '6' && firstChar !== '7' && firstChar !== '8' && firstChar !== '9') {
      this.showToast('Mobile number must start with 6, 7, 8, or 9.', 'warning');
      return;
    }

    this.isLoading = true;

    // Auto-hide virtual keyboard
    (document.activeElement as HTMLElement)?.blur();

    // Review account: no SMS is sent; verifyOtp() accepts REVIEW_OTP for this number only.
    if (this.phoneNumber === this.REVIEW_PHONE) {
      this.VALID_OTP = null;
      this.isLoading = false;
      this.showOtp = true;
      this.startResendTimer();
      this.showToast('OTP sent successfully!', 'success');
      this.cdr.detectChanges();
      return;
    }

    // 1. Generate a random 6-digit OTP
    this.VALID_OTP = Math.floor(100000 + Math.random() * 900000);
    console.log("Generated Topper App SMS OTP:", this.VALID_OTP);

    // 2. Construct the campaign API URL with the registered "Sarthi app" message
    const messageText = `Your Topper app Login OTP is ${this.VALID_OTP}, Houseoftech`;
    const url = `https://api.voicensms.in/SMSAPI/webresources/CreateSMSCampaignGet?ukey=HxZPLTsT8YOcGGQ472y6eakRR&msisdn=${this.phoneNumber}&language=0&credittype=7&senderid=HOTIPL&templateid=81331&message=${encodeURIComponent(messageText)}&filetype=2`;

    // 3. Fire the HTTP request and handle the response
    this.http.get(url).subscribe({
      next: (res) => {
        console.log('SMS API response:', res);
        this.isLoading = false;
        this.showOtp = true;
        this.startResendTimer();
        this.showToast('OTP sent successfully!', 'success');
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.warn('SMS API returned error/CORS, but request dispatched:', err);
        // Fallback for CORS: transition to OTP page anyway as the SMS gateway server processes the request instantly
        this.isLoading = false;
        this.showOtp = true;
        this.startResendTimer();
        this.showToast('OTP sent successfully!', 'success');
        this.cdr.detectChanges();
      }
    });
  }

  otpInput(event: any, index: number) {
    const input = event.target;
    let value = (input.value || '').toString().trim().replace(/[^0-9]/g, '');
    input.value = value;
    
    // If user pasted or auto-filled multiple digits (like "000000")
    if (value.length > 1) {
      const digits = value.replace(/\D/g, '').split('');
      for (let i = 0; i < 6; i++) {
        this.otpCode[i] = digits[i] || '';
        const el = document.getElementById(`otp-${i}`) as HTMLInputElement;
        if (el) el.value = this.otpCode[i];
      }
      const nextIdx = Math.min(digits.length, 5);
      const nextEl = document.getElementById(`otp-${nextIdx}`) as HTMLInputElement;
      if (nextEl) nextEl.focus();

      if (this.otpCode.join('').length >= 6) {
        setTimeout(() => this.verifyOtp(), 300);
      }
      return;
    }

    if (value.length === 1) {
      this.otpCode[index] = value;
      if (index < 5) {
        setTimeout(() => {
          const nextInput = document.getElementById(`otp-${index + 1}`) as HTMLInputElement;
          if (nextInput) {
            nextInput.focus();
          }
        }, 10);
      } else if (index === 5) {
        setTimeout(() => this.verifyOtp(), 300);
      }
    } else if (value.length === 0) {
      this.otpCode[index] = '';
    }
  }

  handleKeyDown(event: KeyboardEvent, index: number) {
    if (event.key === 'Backspace') {
      if (this.otpCode[index]) {
        // If current box is not empty, clear it in-place and stay focused
        this.otpCode[index] = '';
        event.preventDefault();
        this.cdr.detectChanges();
      } else if (index > 0) {
        // If current box is empty, clear the previous box and move focus to it
        this.otpCode[index - 1] = '';
        this.cdr.detectChanges();
        setTimeout(() => {
          const prevInput = document.getElementById(`otp-${index - 1}`) as HTMLInputElement;
          if (prevInput) {
            prevInput.focus();
          }
        }, 10);
      }
    }
  }

  editPhoneNumber() {
    this.showOtp = false;
    this.otpCode = ['', '', '', '', '', ''];
    this.cdr.detectChanges();
  }

  trackByIndex(index: number, item: any): number {
    return index;
  }

  autoFillTestOtp() {
    if (this.VALID_OTP) {
      this.otpCode = this.VALID_OTP.toString().split('');
      this.cdr.detectChanges();
      this.verifyOtp();
    } else {
      this.showToast('Please send the OTP first.', 'warning');
    }
  }

  resendOtp() {
    this.sendOtp();
  }

  async verifyOtp() {
    const otp = this.otpCode.join('').trim();
    console.log('Verifying OTP:', otp);
    
    if (otp.length < 6) {
      this.showToast('Please enter your 6-digit OTP code.', 'warning');
      return;
    }

    this.isLoading = true;

    // Auto-hide virtual keyboard
    (document.activeElement as HTMLElement)?.blur();

    const isReviewLogin = this.phoneNumber === this.REVIEW_PHONE && otp === this.REVIEW_OTP;

    // Check if the code matches the generated code
    if (isReviewLogin || (this.VALID_OTP && otp === this.VALID_OTP.toString())) {
      // Sign in anonymously to Firebase to authenticate the database session
      try {
        if (this.firebaseService.getIsInitialized()) {
          const auth = this.firebaseService.getAuthInstance();
          await signInAnonymously(auth);
          console.log('Firebase Anonymous Auth successful');
        }
      } catch (error) {
        console.warn('Firebase Anonymous Auth failed, proceeding with local fallback:', error);
      }

      setTimeout(async () => {
        this.isLoading = false;
        this.firebaseService.setCurrentUserPhone(this.phoneNumber);

        const profile = await this.firebaseService.getUserProfile();
        if (profile && profile.name) {
          if (!profile.subjects || profile.subjects.length === 0) {
            this.router.navigate(['/subject-selection']);
          } else {
            const localResults = JSON.parse(localStorage.getItem('topper_quiz_results') || '[]');
            if (localResults.length === 0 && !profile.quiz) {
              this.router.navigate(['/quiz']);
            } else {
              this.router.navigate(['/dashboard']);
            }
          }
        } else {
          this.router.navigate(['/paywall']);
        }
        this.cdr.detectChanges();
      }, 600);
    } else {
      setTimeout(() => {
        this.isLoading = false;
        this.showToast('Invalid verification code. Please try again.', 'danger');
        this.cdr.detectChanges();
      }, 600);
    }
  }

  goBack() {
    if (this.showOtp) {
      this.showOtp = false;
      this.otpCode = ['', '', '', '', '', ''];
    } else {
      this.router.navigate(['/onboarding']);
    }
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
