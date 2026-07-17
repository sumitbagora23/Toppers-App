import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonContent, IonButton } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonButton]
})
export class ProfilePage implements OnInit {
  userName = 'Student';
  userPhone = '';
  isPremium = false;

  constructor(
    private router: Router,
    private firebaseService: FirebaseService
  ) {}

  async ngOnInit() {
    this.userPhone = this.firebaseService.getCurrentUserPhone() || '9999999999';

    // Fetch user details
    const profile = await this.firebaseService.getUserProfile();
    if (profile) {
      this.userName = profile.name || 'Student';
    }

    const subscription = await this.firebaseService.getUserSubscription(this.userPhone);
    if (subscription && subscription.status === 'active') {
      this.isPremium = true;
    } else {
      this.isPremium = localStorage.getItem('topper_premium_paid') === 'true';
    }
  }

  goBack() {
    this.router.navigate(['/dashboard']);
  }

  logout() {
    this.firebaseService.logout();
    this.router.navigate(['/auth']);
  }
}
