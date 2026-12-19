from pydantic import BaseModel, EmailStr, Field, ConfigDict, SecretStr


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: SecretStr = Field(min_length=12, max_length=128)


class Registration(Credentials):
    full_name: str = Field(min_length=1, max_length=72, pattern=r".*\S.*")


class Profile(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    role: str
    full_name: str
