import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { Role } from '../common/enums';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {}

  async register(email: string, password: string, name: string) {
    const user = await this.usersService.create(email, password, name);
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    };
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await this.usersService.validatePassword(
      user,
      password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    };
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }

  async getGuestToken() {
    const guestId = `guest_${uuidv4()}`;
    const payload = {
      sub: guestId,
      role: Role.GUEST,
      name: 'Guest',
      isGuest: true,
    };
    return {
      access_token: this.jwtService.sign(payload, { expiresIn: '4h' }),
      user: {
        id: guestId,
        name: 'Guest',
        role: Role.GUEST,
      },
    };
  }

  async validateUser(userId: string) {
    if (userId.startsWith('guest_')) {
      return { id: userId, role: Role.GUEST, name: 'Guest' };
    }
    return this.usersService.findById(userId);
  }
}
