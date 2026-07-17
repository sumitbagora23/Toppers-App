import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonContent, IonButton, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowForward } from 'ionicons/icons';

@Component({
  selector: 'app-onboarding',
  templateUrl: './onboarding.page.html',
  styleUrls: ['./onboarding.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonButton, IonIcon]
})
export class OnboardingPage {
  currentStep = 0;

  steps = [
    {
      title: 'Know where you stand',
      description: 'See your progress and compare with your class. Stay on top, every day.',
      imageClass: 'trophy-bg',
      emoji: '🏆',
      imageSrc: 'assets/student_trophy.png'
    },
    {
      title: 'Learn with AI Tutor',
      description: 'Get easy, step-by-step explanations in a way you actually understand.',
      imageClass: 'robot-bg',
      emoji: '🤖',
      imageSrc: 'assets/robot_mascot.png'
    },
    {
      title: 'Upload a question, get answers',
      description: 'Snap a photo or upload your doubt. Get clear answers in seconds.',
      imageClass: 'phone-bg',
      emoji: '📸',
      imageSrc: 'assets/phone_mockup.png'
    }
  ];

  constructor(private router: Router) {
    addIcons({ arrowForward });
  }

  nextStep() {
    if (this.currentStep < this.steps.length - 1) {
      this.currentStep++;
    } else {
      this.router.navigate(['/auth']);
    }
  }

  skip() {
    this.router.navigate(['/auth']);
  }
}
