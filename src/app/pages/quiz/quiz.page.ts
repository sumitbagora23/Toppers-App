import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonContent, IonButton, ToastController } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';

interface Question {
  subject: string;
  text: string;
  options: string[];
  correctAnswer: string;
}

@Component({
  selector: 'app-quiz',
  templateUrl: './quiz.page.html',
  styleUrls: ['./quiz.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonButton]
})
export class QuizPage implements OnInit {
  currentIndex = 0;
  selectedOption = '';
  score = 0;
  answers: { questionText: string; selectedAnswer: string; isCorrect: boolean }[] = [];
  isLoading = false;

  questions: Question[] = [
    {
      subject: 'Math',
      text: 'What is 15% of 200?',
      options: ['30', '25', '35', '40'],
      correctAnswer: '30'
    },
    {
      subject: 'English',
      text: 'Choose the synonym of ‘rapid’:',
      options: ['Slow', 'Quick', 'Heavy', 'Loud'],
      correctAnswer: 'Quick'
    },
    {
      subject: 'Hindi',
      text: "'पुस्तक' का अर्थ है:",
      options: ['Pen', 'Book', 'Bag', 'Desk'],
      correctAnswer: 'Book'
    },
    {
      subject: 'Computer Sci.',
      text: 'HTML stands for:',
      options: [
        'Hyper Text Markup Language',
        'High Text Machine Lang',
        'Hyper Transfer Markup',
        'Home Tool Language'
      ],
      correctAnswer: 'Hyper Text Markup Language'
    },
    {
      subject: 'Social Studies',
      text: 'The capital of Australia is:',
      options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'],
      correctAnswer: 'Canberra'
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
      console.warn('Failed to load profile in quiz page:', e);
    }
  }

  selectOption(opt: string) {
    this.selectedOption = opt;
  }

  goBack() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.selectedOption = '';
    } else {
      this.router.navigate(['/subject-selection']);
    }
  }

  async nextQuestion() {
    if (!this.selectedOption) {
      const toast = await this.toastController.create({
        message: 'Please choose an option to continue.',
        duration: 2000,
        position: 'bottom',
        color: 'warning'
      });
      await toast.present();
      return;
    }

    const currentQuestion = this.questions[this.currentIndex];
    const isCorrect = this.selectedOption === currentQuestion.correctAnswer;
    
    if (isCorrect) {
      this.score++;
    }

    this.answers.push({
      questionText: currentQuestion.text,
      selectedAnswer: this.selectedOption,
      isCorrect
    });

    if (this.currentIndex < this.questions.length - 1) {
      this.currentIndex++;
      this.selectedOption = '';
    } else {
      // Save result and route to results screen
      this.isLoading = true;
      try {
        await this.firebaseService.saveQuizResult(this.score, this.questions.length, this.answers);
        this.router.navigate(['/quiz-results'], { 
          queryParams: { score: this.score, total: this.questions.length }
        });
      } catch (err: any) {
        console.error(err);
        this.router.navigate(['/quiz-results'], { 
          queryParams: { score: this.score, total: this.questions.length }
        });
      } finally {
        this.isLoading = false;
      }
    }
  }
}
