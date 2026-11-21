package domain

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	appweb "github.com/ZevixQuatol/whole-zone/api/internal/web"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type Handler struct{ service *Service }

func NewHandler(service *Service) *Handler { return &Handler{service: service} }

func (h *Handler) RegisterRoutes(api *gin.RouterGroup, access *account.Handler) {
	domains := api.Group("/domains")
	domains.GET("", h.list)
	domains.GET("/:slug", h.detail)
	domains.POST("", access.Auth(), access.CSRF(), h.create)
	domains.PUT("/:id/members/me", access.Auth(), access.CSRF(), h.join)
	domains.DELETE("/:id/members/me", access.Auth(), access.CSRF(), h.leave)
	// Gin requires sibling wildcard segments to use the same name as /points/:slug.
	api.GET("/points/:slug/related", h.related)
	api.GET("/account/domains", access.Auth(), h.mine)
}

func (h *Handler) list(c *gin.Context) {
	limit, _ := strconv.Atoi(c.Query("limit"))
	items, err := h.service.List(c.Request.Context(), c.Query("q"), limit)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": responses(items)})
}

func (h *Handler) detail(c *gin.Context) {
	item, err := h.service.Detail(c.Request.Context(), c.Param("slug"))
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, responseOf(item))
}

func (h *Handler) mine(c *gin.Context) {
	items, err := h.service.Mine(c.Request.Context(), account.Current(c).User.ID)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": responses(items)})
}

func (h *Handler) related(c *gin.Context) {
	id, ok := resourceID(c, "slug", "寰点")
	if !ok {
		return
	}
	limit, _ := strconv.Atoi(c.Query("limit"))
	items, err := h.service.Related(c.Request.Context(), id, limit)
	if err != nil {
		h.fail(c, err)
		return
	}
	result := make([]correlationResponse, 0, len(items))
	for _, item := range items {
		result = append(result, correlationResponse{
			Point: pointResponse{
				ID: item.Point.ID, Slug: item.Point.Slug, Name: item.Point.Name,
				Origin: item.Point.Origin, Authority: item.Point.Authority,
			},
			SharedDomains: item.SharedDomains,
		})
	}
	c.JSON(http.StatusOK, gin.H{"items": result})
}

func (h *Handler) create(c *gin.Context) {
	var input CreateInput
	if err := c.ShouldBindJSON(&input); err != nil {
		appweb.Abort(c, http.StatusBadRequest, "INVALID_JSON", "请求格式错误")
		return
	}
	item, err := h.service.Create(c.Request.Context(), account.Current(c).User, input)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"domain": responseOf(item)})
}

func (h *Handler) join(c *gin.Context) {
	id, ok := domainID(c)
	if !ok {
		return
	}
	if err := h.service.Join(c.Request.Context(), id, account.Current(c).User.ID); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) leave(c *gin.Context) {
	id, ok := domainID(c)
	if !ok {
		return
	}
	if err := h.service.Leave(c.Request.Context(), id, account.Current(c).User.ID); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func domainID(c *gin.Context) (uuid.UUID, bool) {
	return resourceID(c, "id", "域")
}

func resourceID(c *gin.Context, param, name string) (uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param(param))
	if err != nil {
		appweb.Abort(c, http.StatusUnprocessableEntity, "INVALID_ID", name+" ID 无效")
		return uuid.Nil, false
	}
	return id, true
}

func (h *Handler) fail(c *gin.Context, err error) {
	var validation ValidationError
	switch {
	case errors.Is(err, ErrNotFound):
		appweb.Abort(c, http.StatusNotFound, "DOMAIN_NOT_FOUND", "域不存在")
	case errors.Is(err, ErrConflict):
		appweb.Abort(c, http.StatusConflict, "DOMAIN_CONFLICT", "域名称已经存在")
	case errors.Is(err, ErrPoint):
		appweb.Abort(c, http.StatusUnprocessableEntity, "DOMAIN_POINT_INVALID", "种子寰点不存在或已经失效")
	case errors.As(err, &validation):
		appweb.Abort(c, http.StatusUnprocessableEntity, "VALIDATION_FAILED", validation.Message)
	default:
		appweb.Abort(c, http.StatusInternalServerError, "INTERNAL_ERROR", "系统暂时无法处理域请求")
	}
}

type response struct {
	ID          uuid.UUID       `json:"id"`
	Slug        string          `json:"slug"`
	Name        string          `json:"name"`
	Description string          `json:"description"`
	CreatedBy   *uuid.UUID      `json:"createdBy,omitempty"`
	MemberCount int64           `json:"memberCount"`
	SeedPoints  []pointResponse `json:"seedPoints"`
	CreatedAt   time.Time       `json:"createdAt"`
}

type pointResponse struct {
	ID        uuid.UUID `json:"id"`
	Slug      string    `json:"slug"`
	Name      string    `json:"name"`
	Origin    string    `json:"origin"`
	Authority string    `json:"authority"`
}

type correlationResponse struct {
	Point         pointResponse `json:"point"`
	SharedDomains int64         `json:"sharedDomains"`
}

func responseOf(item Detail) response {
	points := make([]pointResponse, 0, len(item.SeedPoints))
	for _, point := range item.SeedPoints {
		points = append(points, pointResponse{
			ID: point.ID, Slug: point.Slug, Name: point.Name,
			Origin: point.Origin, Authority: point.Authority,
		})
	}
	return response{
		ID: item.Domain.ID, Slug: item.Domain.Slug, Name: item.Domain.Name,
		Description: item.Domain.Description, CreatedBy: item.Domain.CreatedBy,
		MemberCount: item.Domain.MemberCount, SeedPoints: points,
		CreatedAt: item.Domain.CreatedAt,
	}
}

func responses(items []Detail) []response {
	result := make([]response, 0, len(items))
	for _, item := range items {
		result = append(result, responseOf(item))
	}
	return result
}
