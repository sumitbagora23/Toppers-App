import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, IonButton, ToastController } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';

interface MockQuestion {
  subject: string;
  text: string;
  options: string[];
  correctAnswer: string;
}

@Component({
  selector: 'app-mock-test',
  templateUrl: './mock-test.page.html',
  styleUrls: ['./mock-test.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonButton]
})
export class MockTestPage implements OnInit {
  currentIndex = 0;
  selectedOption = '';
  isGuessing = false;
  isLoading = false;

  userAnswers: string[] = [];
  guessesCount = 0;
  score = 0;

  questions: MockQuestion[] = [
    {
      subject: 'Economy',
      text: 'Who regulates the monetary policy in India?',
      options: ['SEBI', 'RBI', 'Ministry of Finance', 'NITI Aayog'],
      correctAnswer: 'RBI'
    },
    {
      subject: 'History',
      text: 'The famous Indus Valley site Harappa is located near which river?',
      options: ['Ganges', 'Indus', 'Ravi', 'Yamuna'],
      correctAnswer: 'Ravi'
    },
    {
      subject: 'Current Affairs',
      text: 'Which country hosted the G20 Summit in 2023?',
      options: ['India', 'Brazil', 'Indonesia', 'South Africa'],
      correctAnswer: 'India'
    },
    {
      subject: 'Science',
      text: 'What is the chemical symbol for Gold?',
      options: ['Gd', 'Au', 'Ag', 'Fe'],
      correctAnswer: 'Au'
    },
    {
      subject: 'Polity',
      text: 'Who is the guardian of the Fundamental Rights in India?',
      options: ['President', 'Parliament', 'Supreme Court', 'Prime Minister'],
      correctAnswer: 'Supreme Court'
    }
  ];

  constructor(
    private router: Router,
    private firebaseService: FirebaseService,
    private toastController: ToastController
  ) {}

  async ngOnInit() {
    try {
      const profile = await this.firebaseService.getUserProfile();
      if (profile && (profile.grade === '11' || profile.grade === '12')) {
        this.questions.push({
          subject: 'Arts',
          text: 'Who painted the famous artwork "Mona Lisa"?',
          options: ['Vincent van Gogh', 'Leonardo da Vinci', 'Pablo Picasso', 'Michelangelo'],
          correctAnswer: 'Leonardo da Vinci'
        });
        this.questions.push({
          subject: 'Commerce',
          text: 'In accounting, what does double-entry bookkeeping require?',
          options: ['Only assets to be recorded', 'Equal debits and credits', 'Only cash transactions', 'Single ledger entry'],
          correctAnswer: 'Equal debits and credits'
        });
      }
    } catch (e) {
      console.warn('Failed to load profile in mock test page:', e);
    }
  }

  selectOption(opt: string) {
    this.selectedOption = opt;
  }

  async nextQuestion() {
    if (!this.selectedOption) {
      this.showToast('Please select an option.', 'warning');
      return;
    }

    const currentQuestion = this.questions[this.currentIndex];
    const isCorrect = this.selectedOption === currentQuestion.correctAnswer;
    if (isCorrect) {
      this.score++;
    }

    if (this.isGuessing) {
      this.guessesCount++;
    }

    this.userAnswers.push(this.selectedOption);

    if (this.currentIndex < this.questions.length - 1) {
      this.currentIndex++;
      this.selectedOption = '';
      this.isGuessing = false;
    } else {
      this.isLoading = true;
      const phone = this.firebaseService.getCurrentUserPhone() || '9999999999';
      
      const overallReadiness = Math.round((this.score / this.questions.length) * 100);
      const confidence = Math.round(((this.questions.length - this.guessesCount) / this.questions.length) * 100);
      
      const subjectAccuracy: any = {};
      this.questions.forEach((q, index) => {
        subjectAccuracy[q.subject] = this.userAnswers[index] === q.correctAnswer ? 100 : 0;
      });

      const mockData = {
        overallReadiness,
        confidence,
        guesses: this.guessesCount,
        subjectAccuracy
      };

      try {
        await this.firebaseService.saveMockTestResult(phone, mockData);
        this.router.navigate(['/report-result']);
      } catch (err) {
        console.error(err);
        this.router.navigate(['/report-result']);
      } finally {
        this.isLoading = false;
      }
    }
  }

  goBack() {
    this.router.navigate(['/dashboard']);
  }

  private async showToast(message: string, color: 'success' | 'warning' | 'danger') {
    const toast = await this.toastController.create({
      message,
      duration: 2000,
      position: 'bottom',
      color
    });
    await toast.present();
  }
}
