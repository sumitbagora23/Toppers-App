import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';

@Component({
  selector: 'app-splash',
  templateUrl: './splash.page.html',
  styleUrls: ['./splash.page.scss'],
  standalone: true,
  imports: [IonContent]
})
export class SplashPage implements OnInit {

  constructor(private router: Router, private firebaseService: FirebaseService) { }

  ngOnInit() {
    setTimeout(async () => {
      // Check if user is already logged in
      const isLoggedIn = localStorage.getItem('topper_user_phone') !== null;

      if (!isLoggedIn) {
        this.router.navigate(['/onboarding'], { replaceUrl: true });
        return;
      }

      const profile = await this.firebaseService.getUserProfile();
      if (!profile || !profile.name) {
        this.router.navigate(['/profile-setup'], { replaceUrl: true });
        return;
      }

      if (!profile.subjects || profile.subjects.length === 0) {
        this.router.navigate(['/subject-selection'], { replaceUrl: true });
        return;
      }

      const localResults = JSON.parse(localStorage.getItem('topper_quiz_results') || '[]');
      if (localResults.length === 0 && !profile.quiz) {
        this.router.navigate(['/quiz'], { replaceUrl: true });
        return;
      }

      this.router.navigate(['/dashboard'], { replaceUrl: true });
    }, 2500);
  }

}
