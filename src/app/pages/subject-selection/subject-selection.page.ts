import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { IonContent, IonButton, ToastController } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';

@Component({
  selector: 'app-subject-selection',
  templateUrl: './subject-selection.page.html',
  styleUrls: ['./subject-selection.page.scss'],
  standalone: true,
  imports: [CommonModule, IonContent, IonButton]
})
export class SubjectSelectionPage implements OnInit {
  selectedSubjects: string[] = ['Math']; // default select Math as in screenshot
  isLoading = false;
  userName = '';
  isGrade11or12 = false;
  currentStep = 1; 
  selectedStream = ''; 
  questionsCount = 5;
 
  subjects: { name: string; icon: string }[] = [];

  constructor(
    private router: Router,
    private firebaseService: FirebaseService,
    private toastController: ToastController
  ) {}

  async ngOnInit() {
    const profile = await this.firebaseService.getUserProfile();
    if (profile) {
      if (profile.name) {
        this.userName = profile.name.split(' ')[0];
      }
      if (profile.grade === '11' || profile.grade === '12') {
        this.isGrade11or12 = true;
        this.questionsCount = 7;
        this.currentStep = 1; 
        if (profile.stream) {
          this.selectedStream = profile.stream;
        }
      } else {
        this.isGrade11or12 = false;
        this.questionsCount = 5;
        this.currentStep = 2; 
      }
      if (profile.subjects && profile.subjects.length > 0) {
        this.selectedSubjects = [...profile.subjects];
      }
    }
    this.updateSubjectsList();
  }

  updateSubjectsList() {
    if (this.isGrade11or12 && this.selectedStream) {
      if (this.selectedStream === 'Science') {
        this.subjects = [
          { name: 'Math', icon: 'calculator' },
          { name: 'Physics', icon: 'flask' },
          { name: 'Chemistry', icon: 'flask' },
          { name: 'Biology', icon: 'flask' },
          { name: 'Computer Sci.', icon: 'laptop' },
          { name: 'English', icon: 'book' }
        ];
      } else if (this.selectedStream === 'Commerce') {
        this.subjects = [
          { name: 'Accountancy', icon: 'calculator' },
          { name: 'Business Studies', icon: 'globe' },
          { name: 'Economics', icon: 'calculator' },
          { name: 'Math', icon: 'calculator' },
          { name: 'Computer Sci.', icon: 'laptop' },
          { name: 'English', icon: 'book' }
        ];
      } else if (this.selectedStream === 'Arts') {
        this.subjects = [
          { name: 'History', icon: 'globe' },
          { name: 'Geography', icon: 'globe' },
          { name: 'Political Sci.', icon: 'book' },
          { name: 'Sociology', icon: 'book' },
          { name: 'English', icon: 'book' },
          { name: 'Hindi', icon: 'languages' }
        ];
      }
    } else {
      this.subjects = [
        { name: 'Math', icon: 'calculator' },
        { name: 'Science', icon: 'flask' },
        { name: 'English', icon: 'book' },
        { name: 'Social Studies', icon: 'globe' },
        { name: 'Hindi', icon: 'languages' },
        { name: 'Computer Sci.', icon: 'laptop' }
      ];
    }
  }

  selectStream(stream: string) {
    this.selectedStream = stream;
  }

  async continueToSubjects() {
    if (!this.selectedStream) {
      this.showToast('Please choose a stream to continue.', 'warning');
      return;
    }
    try {
      const profile = await this.firebaseService.getUserProfile();
      if (profile) {
        profile.stream = this.selectedStream;
        await this.firebaseService.saveUserProfile(profile);
      }
    } catch (e) {
      console.warn(e);
    }
    this.updateSubjectsList();
    if (this.selectedSubjects.length === 0 || !this.selectedSubjects.some(s => this.subjects.some(sub => sub.name === s))) {
      if (this.selectedStream === 'Science') this.selectedSubjects = ['Math', 'Physics'];
      else if (this.selectedStream === 'Commerce') this.selectedSubjects = ['Accountancy', 'Economics'];
      else if (this.selectedStream === 'Arts') this.selectedSubjects = ['History', 'Geography'];
    }
    this.currentStep = 2;
  }

  toggleSubject(subjectName: string) {
    const idx = this.selectedSubjects.indexOf(subjectName);
    if (idx > -1) {
      this.selectedSubjects.splice(idx, 1);
    } else {
      this.selectedSubjects.push(subjectName);
    }
  }

  isSelected(subjectName: string): boolean {
    return this.selectedSubjects.includes(subjectName);
  }

  async saveSubjects() {
    if (this.selectedSubjects.length === 0) {
      this.showToast('Please select at least one subject to start.', 'warning');
      return;
    }

    this.isLoading = true;
    try {
      const profile = await this.firebaseService.getUserProfile();
      const isAlreadyOnboarded = profile && profile.subjects && profile.subjects.length > 0;

      if (profile) {
        profile.subjects = this.selectedSubjects;
        profile.stream = this.selectedStream || null;
        await this.firebaseService.saveUserProfile(profile);
      }
      
      if (isAlreadyOnboarded) {
        this.router.navigate(['/dashboard']);
      } else {
        this.router.navigate(['/quiz']);
      }
    } catch (err: any) {
      this.showToast(err.message || 'Failed to save subjects.', 'danger');
    } finally {
      this.isLoading = false;
    }
  }

  async goBack() {
    if (this.isGrade11or12 && this.currentStep === 2) {
      this.currentStep = 1;
    } else {
      const profile = await this.firebaseService.getUserProfile();
      if (!profile || !profile.subjects || profile.subjects.length === 0) {
        this.router.navigate(['/profile-setup']);
      } else {
        this.router.navigate(['/dashboard']);
      }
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
