import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, IonButton, ToastController } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';

@Component({
  selector: 'app-profile-setup',
  templateUrl: './profile-setup.page.html',
  styleUrls: ['./profile-setup.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonButton]
})
export class ProfileSetupPage {
  name = '';
  board = 'CBSC';
  selectedGrade = '';
  isLoading = false;

  boards = ['CBSC', 'GBSC', 'Other'];
  grades = ['6', '7', '8', '9', '10', '11', '12'];

  constructor(
    private router: Router,
    private firebaseService: FirebaseService,
    private toastController: ToastController
  ) {}

  selectBoard(b: string) {
    this.board = b;
  }

  selectGrade(g: string) {
    this.selectedGrade = g;
  }

  async saveProfile() {
    if (!this.name.trim()) {
      this.showToast('Please enter your full name.', 'warning');
      return;
    }
    if (!this.board) {
      this.showToast('Please select your board.', 'warning');
      return;
    }
    if (!this.selectedGrade) {
      this.showToast('Please select your grade.', 'warning');
      return;
    }

    this.isLoading = true;
    try {
      await this.firebaseService.saveUserProfile({
        name: this.name.trim(),
        board: this.board,
        grade: this.selectedGrade,
        subjects: [] // will be filled in the next screen
      });
      this.router.navigate(['/subject-selection']);
    } catch (err: any) {
      this.showToast(err.message || 'Failed to create account.', 'danger');
    } finally {
      this.isLoading = false;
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
